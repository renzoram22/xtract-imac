const axios = require('axios');
const config = require('./config');
const taxMapping = require('./mapeo_xtract_impuestos.json');
const { logDiscrepancy } = require('./discrepancy-logger');
const fs = require('fs');
const FormData = require('form-data');
const path = require('path');
const os = require('os');

// Cargar mapeo de proveedores e imputaciones
let mapeoProveedoresImputaciones = {};
try {
    const mapeoData = fs.readFileSync('mapeo_proveedores_imputaciones.json', 'utf8');
    mapeoProveedoresImputaciones = JSON.parse(mapeoData);
    console.log(`✅ Mapeo de proveedores cargado: ${Object.keys(mapeoProveedoresImputaciones).length} proveedores`);
} catch (error) {
    console.warn('⚠️  No se pudo cargar el mapeo de proveedores:', error.message);
    console.warn('   Se usarán valores por defecto para maestro e instancia');
}

// Cargar mapeo de divisiones por CUIT
let divisionPorCuit = [];
try {
    const divisionData = fs.readFileSync('division_por_cuit.json', 'utf8');
    divisionPorCuit = JSON.parse(divisionData);
    console.log(`✅ Mapeo de divisiones por CUIT cargado: ${divisionPorCuit.length} registros`);
} catch (error) {
    console.warn('⚠️  No se pudo cargar el mapeo de divisiones por CUIT:', error.message);
    console.warn('   No se podrá mapear clientes a divisiones');
}

// Cargar mapeo de proveedores eventuales
let proveedoresEventuales = [];
try {
    const eventualesData = fs.readFileSync('proveedores_eventuales.json', 'utf8');
    proveedoresEventuales = JSON.parse(eventualesData);
    console.log(`✅ Mapeo de proveedores eventuales cargado: ${proveedoresEventuales.length} proveedores`);
} catch (error) {
    console.warn('⚠️  No se pudo cargar el mapeo de proveedores eventuales:', error.message);
    console.warn('   No se aplicará la lógica de proveedores eventuales');
}

/**
 * Busca maestro e instancia por CUIT del proveedor en el mapeo de imputaciones
 * @param {string} cuitProveedor - CUIT del proveedor
 * @returns {Object} Objeto con {maestro: string, instancia: string}
 */
function buscarMaestroEInstancia(cuitProveedor) {
    if (!cuitProveedor) {
        return { maestro: 'CCO', instancia: '3', cuentaContable: undefined };
    }
    
    // Normalizar CUIT (remover guiones y espacios)
    const normalizedCuit = cuitProveedor.replace(/[-\s]/g, '');
    
    const proveedorData = mapeoProveedoresImputaciones[normalizedCuit];
    
    if (proveedorData) {
        return {
            maestro: proveedorData.maestro || 'CCO',
            instancia: proveedorData.instancia || '3',
            cuentaContable: proveedorData.cuentaContable
        };
    }
    
    // Si no se encuentra, usar valores por defecto
    console.log(`⚠️  Proveedor con CUIT ${cuitProveedor} no encontrado en mapeo de imputaciones. Usando valores por defecto.`);
    return { maestro: 'CCO', instancia: '3', cuentaContable: undefined };
}

/**
 * Calcula importes consistentes validando que la suma sea correcta
 * @param {Object} invoice - Objeto de factura de Xtract
 * @param {string} imacId - ID de la factura en IMAC (opcional)
 * @returns {Object} Objeto con importes consistentes y validación
 */
function calculateConsistentAmounts(invoice, imacId = null) {
    const totalAmount = parseFloat(invoice.total_amount || 0);
    
    // Calcular subtotal desde productos si está disponible
    let subtotalSinIva = 0;
    if (invoice.products && Array.isArray(invoice.products) && invoice.products.length > 0) {
        subtotalSinIva = invoice.products.reduce((sum, product) => {
            return sum + parseFloat(product.amount || 0);
        }, 0);
        console.log(`ℹ️  Subtotal calculado desde productos: $${subtotalSinIva.toLocaleString()}`);
    } else {
        subtotalSinIva = parseFloat(invoice.extras?.subtotal_sin_iva || 0);
        console.log(`ℹ️  Subtotal desde campo extras: $${subtotalSinIva.toLocaleString()}`);
    }
    
    // Separar impuestos internos de otros impuestos
    let sumaImpuestosInternos = 0;
    let sumaImpuestosExternos = 0;
    
    if (invoice.taxes && Array.isArray(invoice.taxes)) {
        invoice.taxes.forEach(tax => {
            const amount = parseFloat(tax.amount || 0);
            if (tax.key === 'impuestos_internos') {
                sumaImpuestosInternos += amount;
            } else {
                sumaImpuestosExternos += amount;
            }
        });
    }
    
    // Considerar descuentos si están disponibles
    const discountAmount = parseFloat(invoice.extras?.discount_amount || 0);
    
    // Calcular total considerando impuestos internos como parte del bruto y descuentos
    // Si discountAmount es negativo (como viene de Xtract), convertirlo a positivo para restar correctamente
    const discountToSubtract = Math.abs(discountAmount);
    const totalCalculado = subtotalSinIva + sumaImpuestosInternos + sumaImpuestosExternos - discountToSubtract;
    const diferencia = Math.abs(totalAmount - totalCalculado);
    const tolerancia = 0.01; // 1 centavo de tolerancia
    
    let importeSinImpuestosOrigen = subtotalSinIva;
    let importeTotalOrigen = totalAmount;
    let hasDiscrepancy = false;
    let errorMessage = '';
    
    if (diferencia > tolerancia) {
        hasDiscrepancy = true;
        
        console.warn(`⚠️  Inconsistencia detectada en factura ${invoice.number || invoice.id}:`);
        console.warn(`   - Total Xtract: $${totalAmount.toLocaleString()}`);
        console.warn(`   - Subtotal + Impuestos: $${totalCalculado.toLocaleString()}`);
        console.warn(`   - Diferencia: $${diferencia.toLocaleString()}`);
        
        // Crear mensaje corto del error
        errorMessage = `Discrepancia en factura ${invoice.number || invoice.id}: ` +
            `Total Xtract $${totalAmount.toLocaleString()} vs Calculado $${totalCalculado.toLocaleString()} ` +
            `(Diferencia: $${diferencia.toLocaleString()}). No enviada a IMAC.`;
        
        // Loggear la discrepancia con IDs
        const discrepancyData = {
            numeroFactura: invoice.number || invoice.id,
            proveedor: invoice.provider_business_name || 'N/A',
            totalXtract: totalAmount,
            subtotalSinIva: subtotalSinIva,
            sumaImpuestosInternos: sumaImpuestosInternos,
            sumaImpuestosExternos: sumaImpuestosExternos,
            sumaImpuestosTotal: sumaImpuestosInternos + sumaImpuestosExternos,
            discountAmount: discountAmount,
            totalCalculado: totalCalculado,
            diferencia: diferencia,
            tolerancia: tolerancia,
            ajusteAplicado: totalAmount > (sumaImpuestosInternos + sumaImpuestosExternos) ? 'subtotal' : 'total',
            enviadoAImac: false,
            errorMessage: errorMessage
        };
        
        logDiscrepancy(invoice.id, imacId, discrepancyData);
        
        // Priorizar el total de Xtract y ajustar el subtotal
        const sumaImpuestosTotal = sumaImpuestosInternos + sumaImpuestosExternos;
        if (totalAmount > sumaImpuestosTotal) {
            importeSinImpuestosOrigen = totalAmount - sumaImpuestosTotal;
            console.warn(`   - Ajustando subtotal a: $${importeSinImpuestosOrigen.toLocaleString()}`);
        } else {
            // Si el total es menor que los impuestos, usar el total calculado
            importeTotalOrigen = totalCalculado;
            console.warn(`   - Usando total calculado: $${importeTotalOrigen.toLocaleString()}`);
        }
    }
    
    // Determinar si es factura en dólares
    const currency = invoice.currency?.toUpperCase();
    const isDollarInvoice = currency === 'USD';
    const tipoDeCambio = isDollarInvoice ? parseFloat(invoice.extras?.tipo_de_cambio || 1000) : 1;
    
    // Calcular importes en moneda local (pesos) si es factura en dólares
    let importeSinImpuestosLocal = importeSinImpuestosOrigen;
    let importeTotalLocal = importeTotalOrigen;
    
    if (isDollarInvoice && tipoDeCambio > 0) {
        importeSinImpuestosLocal = importeSinImpuestosOrigen * tipoDeCambio;
        importeTotalLocal = importeTotalOrigen * tipoDeCambio;
    }
    
    return {
        importeSinImpuestosOrigen: importeSinImpuestosOrigen,
        importeTotalOrigen: importeTotalOrigen,
        importeSinImpuestosLocal: importeSinImpuestosLocal,
        importeTotalLocal: importeTotalLocal,
        hasDiscrepancy: hasDiscrepancy,
        errorMessage: errorMessage,
        isDollarInvoice: isDollarInvoice,
        tipoDeCambio: tipoDeCambio,
        discrepancyDetails: hasDiscrepancy ? {
            totalXtract: totalAmount,
            totalCalculado: totalCalculado,
            diferencia: diferencia,
            subtotalSinIva: subtotalSinIva,
            sumaImpuestosInternos: sumaImpuestosInternos,
            sumaImpuestosExternos: sumaImpuestosExternos,
            discountAmount: discountAmount
        } : null
    };
}

/**
 * Función para mapear facturas de Xtract al formato IMAC
 * @param {Object} xtractData - Datos de la API de Xtract
 * @returns {Promise<Array>} Array de facturas mapeadas al formato IMAC
 */
async function mapInvoices(xtractData) {
    if (!xtractData || !xtractData.data || !Array.isArray(xtractData.data)) {
        console.warn('⚠️  No hay datos válidos para mapear');
        return { mappedInvoices: [], unmappedTaxes: [] };
    }

    console.log(`🔄 Mapeando ${xtractData.data.length} facturas de Xtract a formato IMAC...`);

    const mappedInvoices = [];
    const allUnmappedTaxes = [];
    
    for (const invoice of xtractData.data) {
        try {
            // Validar consistencia de importes ANTES de mapear
            const amountValidation = calculateConsistentAmounts(invoice);
            
            // Si hay discrepancia, actualizar Xtract y saltar el mapeo
            if (amountValidation.hasDiscrepancy) {
                console.log(`🚫 Factura ${invoice.number || invoice.id} tiene discrepancia - NO se enviará a IMAC`);
                
                // Actualizar Xtract con el error
                const updateResult = await updateXtractInvoiceWithError(invoice.id, amountValidation.errorMessage);
                
                if (updateResult.success) {
                    console.log(`✅ Factura ${invoice.number || invoice.id} actualizada en Xtract como 'with_errors'`);
                } else {
                    console.error(`❌ Error actualizando factura ${invoice.number || invoice.id} en Xtract:`, updateResult.error);
                }
                
                // Continuar con la siguiente factura sin mapear esta
                continue;
            }
            
            // Mapear impuestos y capturar los no mapeados
            const taxMappingResult = mapImpuestos(invoice);
            
            // Verificar si es proveedor eventual ANTES de buscar en IMAC
            const proveedorEventual = esProveedorEventual(invoice.provider_tax_id, invoice.provider_business_name);
            let proveedorId;
            
            if (proveedorEventual) {
                // Si es proveedor eventual, usar ID fijo "2765" sin buscar en IMAC
                proveedorId = "2765";
                console.log(`ℹ️  Proveedor eventual detectado: ${proveedorEventual.nombre} (CUIT: ${proveedorEventual.cuit}) - Usando proveedor 2765`);
                console.log(`   Tax ID recibido: "${invoice.provider_tax_id}"`);
            } else {
                // Buscar proveedor en IMAC solo si no es eventual
                console.log(`🔍 Buscando proveedor en IMAC con CUIT: ${invoice.provider_tax_id}`);
                proveedorId = await buscarProveedorEnImac(invoice.provider_tax_id);
                
                // Si no se encuentra el proveedor, saltar esta factura
                if (!proveedorId) {
                    console.log(`🚫 Factura ${invoice.number || invoice.id} NO se enviará a IMAC - Proveedor no encontrado`);
                    
                    // Actualizar Xtract con el error
                    const errorMessage = `Proveedor no encontrado en IMAC con CUIT: ${invoice.provider_tax_id}. Factura NO enviada a IMAC.`;
                    const updateResult = await updateXtractInvoiceWithError(invoice.id, errorMessage);
                    
                    if (updateResult.success) {
                        console.log(`✅ Factura ${invoice.number || invoice.id} actualizada en Xtract como 'with_errors'`);
                    } else {
                        console.error(`❌ Error actualizando factura ${invoice.number || invoice.id} en Xtract:`, updateResult.error);
                    }
                    
                    // Continuar con la siguiente factura sin mapear esta
                    continue;
                }
            }
            
            // Verificar división del cliente
            console.log(`🏢 Verificando división del cliente con CUIT: ${invoice.client_tax_id}`);
			const styleDivisionRaw = invoice.extras?.style;
			let divisionFinal;
			if (styleDivisionRaw !== undefined && styleDivisionRaw !== null && String(styleDivisionRaw).trim() !== '') {
				const styleStr = String(styleDivisionRaw).trim();
				const isNumeric = /^\d+$/.test(styleStr);
				const styleNum = isNumeric ? Number(styleStr) : NaN;
				const isSmallintRange = isNumeric && styleNum >= 0 && styleNum <= 32767;
				if (isSmallintRange) {
					console.log(`ℹ️  Usando style de Xtract como división (validado numérico): ${styleStr}`);
					divisionFinal = String(styleNum);
				} else {
					console.warn(`⚠️  style de Xtract no es numérico o está fuera de rango: "${styleStr}". Usando mapeo local por CUIT.`);
					const divisionResult = mapClientToDivision(invoice.client_tax_id);
					if (!divisionResult.success) {
						console.log(`🚫 Factura ${invoice.number || invoice.id} NO enviada - ${divisionResult.error}`);
						
						// Actualizar Xtract con el error
						const updateResult = await updateXtractInvoiceWithError(invoice.id, divisionResult.error);
						
						if (updateResult.success) {
							console.log(`✅ Factura ${invoice.number || invoice.id} actualizada en Xtract como 'with_errors'`);
						} else {
							console.error(`❌ Error actualizando factura en Xtract:`, updateResult.error);
						}
						
						// Continuar con la siguiente factura sin mapear esta
						continue;
					}
					divisionFinal = divisionResult.division;
				}
			} else {
				const divisionResult = mapClientToDivision(invoice.client_tax_id);
				if (!divisionResult.success) {
					console.log(`🚫 Factura ${invoice.number || invoice.id} NO enviada - ${divisionResult.error}`);
					
					// Actualizar Xtract con el error
					const updateResult = await updateXtractInvoiceWithError(invoice.id, divisionResult.error);
					
					if (updateResult.success) {
						console.log(`✅ Factura ${invoice.number || invoice.id} actualizada en Xtract como 'with_errors'`);
					} else {
						console.error(`❌ Error actualizando factura ${invoice.number || invoice.id} en Xtract:`, updateResult.error);
					}
					
					// Continuar con la siguiente factura sin mapear esta
					continue;
				}
				divisionFinal = divisionResult.division;
			}
            
			// Nota: Si existe CAE/CAI pero la fecha de vencimiento es nula o inválida,
			// ahora se permite el envío a IMAC con fechaVencimientoCAI vacío.
            
            // Verificar contrapartidas y countable_account
            console.log(`📋 Verificando contrapartidas y countable_account...`);
            const contrapartidasResult = mapContrapartidas(invoice);
            if (!contrapartidasResult.success) {
                console.log(`🚫 Factura ${invoice.number || invoice.id} NO enviada - ${contrapartidasResult.error}`);
                
                // Actualizar Xtract con el error
                const updateResult = await updateXtractInvoiceWithError(invoice.id, contrapartidasResult.error);
                
                if (updateResult.success) {
                    console.log(`✅ Factura ${invoice.number || invoice.id} actualizada en Xtract como 'with_errors'`);
                } else {
                    console.error(`❌ Error actualizando factura ${invoice.number || invoice.id} en Xtract:`, updateResult.error);
                }
                
                // Continuar con la siguiente factura sin mapear esta
                continue;
            }
            
            // Filtrar contrapartidas con importe 0 (no se envían a IMAC)
            const contrapartidasFiltradas = contrapartidasResult.contrapartidas.filter(c => {
                const importeLocal = parseFloat(c.importeLocal);
                const importeOrigen = parseFloat(c.importeOrigen);
                return importeLocal !== 0 && importeOrigen !== 0;
            });
            
            // Log si se filtraron algunas contrapartidas
            const contrapartidasFiltradasCount = contrapartidasResult.contrapartidas.length - contrapartidasFiltradas.length;
            if (contrapartidasFiltradasCount > 0) {
                console.log(`⚠️  Se filtraron ${contrapartidasFiltradasCount} contrapartida(s) con importe 0 de la factura ${invoice.number || invoice.id}`);
            }
            
            // Actualizar el resultado con las contrapartidas filtradas
            contrapartidasResult.contrapartidas = contrapartidasFiltradas;
            
            // Mapear campos básicos
			// Determinar calculaImportesMonedaLocal
			// Forzamos "0" para enviar importes en moneda local y origen (sin recálculo en IMAC)
			const calculaImportesMonedaLocal = "0";
            
            const mappedInvoice = {
                // Metadata interna (no se envía a IMAC, se elimina antes del envío)
                __xtractId: invoice.id, // ID de la factura en Xtract para actualizaciones
                __xtractNumber: invoice.number || invoice.id, // Número de factura para logs
                __documentUrl: invoice.document_url || null, // URL del documento para subir como adjunto
                
                // Campos obligatorios básicos
                habilitado: "0",
				division: divisionFinal, // División: style de Xtract si existe, sino mapeo por CUIT
                tipo: mapTipoComprobante(invoice.extras?.type), // Tipo de comprobante
                proveedor: proveedorId, // Usar "2765" si es eventual, sino el ID del proveedor encontrado
                moneda: mapCurrency(invoice.currency), // Mapear moneda correctamente
                condicionDePago: "15", // Condición de pago por defecto
                descripcion: `https://platform.xtract.app/invoices/${invoice.id}`,
                signo: mapSignoComprobante(invoice.extras?.type), // Signo basado en tipo de comprobante
                cotizacion: getExchangeRate(invoice), // Usar tipo de cambio real
                
                // Referencias y fechas
                referenciaProveedor: mapReferenciaProveedor(invoice),
				// Fecha contable calculada según reglas solicitadas
				fecha: computeFechaContable(invoice.date, invoice.created_at),
				fechaProveedor: formatDateForImac(invoice.date),
				// fechaRecepcion: no puede ser anterior a fechaProveedor
				fechaRecepcion: computeFechaRecepcionClamped(invoice.date, invoice.created_at),
                fechaDeAlta: formatDateForImac(invoice.date),
                
                // Configuración
				// Se fuerza calculaImportesMonedaLocal = "0" para todas las monedas
				// → Enviamos ambos importes (origen y local) ya calculados y IMAC no recalcula
                calculaImportesMonedaLocal: calculaImportesMonedaLocal,
                origen: "1",
                
                // Importes - Usar los valores validados
                // Para USD: Origen = dólares, Local = pesos (calculados)
                // Para otras monedas: Origen = Local (mismo valor)
                importeSinImpuestosOrigen: amountValidation.importeSinImpuestosOrigen,
                importeSinImpuestosLocal: amountValidation.importeSinImpuestosLocal,
                importeTotalOrigen: amountValidation.importeTotalOrigen,
                importeTotalLocal: amountValidation.importeTotalLocal,
                
                // Impresión fiscal
                impresoFiscal: 0,
                
                // CAI/CAE (opcional)
				// Regla: si falta numeroCAI o fechaVencimientoCAI, enviar ambos como null
				numeroCAI: (invoice.electronic_authorization_id && invoice.extras?.electronic_authorization_id_expiration_date)
					? invoice.electronic_authorization_id
					: null,
				fechaVencimientoCAI: (invoice.electronic_authorization_id && invoice.extras?.electronic_authorization_id_expiration_date)
					? formatDateForImac(invoice.extras.electronic_authorization_id_expiration_date)
					: null,
                
                // Proveedor eventual (solo si es proveedor eventual)
                ...(proveedorEventual ? {
                    proveedorEventual: {
                        nombre: proveedorEventual.nombre,
                        // CUIT debe enviarse sin guiones según requerimiento IMAC
                        cuit: proveedorEventual.cuitSinGuiones || limpiarCuitSinGuiones(proveedorEventual.cuit),
                        localidad: "CABA",
                        condicionIVA: "RI",
                        utilizable: 1
                    }
                } : {}),
                
                // Contrapartidas
                contrapartidas: contrapartidasResult.contrapartidas,
                
                // Impuestos
                impuestos: taxMappingResult.impuestos
            };

            console.log(`✅ Factura ${invoice.number || invoice.id} mapeada exitosamente`);
            mappedInvoices.push(mappedInvoice);
            
            // Agregar impuestos no mapeados con información de la factura
            if (taxMappingResult.impuestosNoMapeados.length > 0) {
                allUnmappedTaxes.push({
                    invoiceId: invoice.id,
                    invoiceNumber: invoice.number,
                    unmappedTaxes: taxMappingResult.impuestosNoMapeados
                });
            }

        } catch (error) {
            console.error(`❌ Error mapeando factura ${invoice.number || invoice.id}:`, error.message);
        }
    }
    
    return { mappedInvoices, unmappedTaxes: allUnmappedTaxes };
}

/**
 * Mapea las contrapartidas de la factura desde el array products de Xtract
 * Regla de moneda:
 * - importeLocal: siempre en pesos argentinos (ARS)
 * - importeOrigen: en la moneda de la factura (USD si es dólar, ARS si es peso)
 * @param {Object} invoice - Objeto de factura de Xtract
 * @returns {Object} Objeto con {success: boolean, contrapartidas: Array, error: string}
 */
function mapContrapartidas(invoice) {
    // Determinar si es factura en dólares y obtener tipo de cambio
    const currency = invoice.currency?.toUpperCase();
    const isDollarInvoice = currency === 'USD';
    const tipoDeCambio = isDollarInvoice ? parseFloat(invoice.extras?.tipo_de_cambio || 1000) : 1;
    
    if (!invoice.products || !Array.isArray(invoice.products) || invoice.products.length === 0) {
        // Fallback si no hay products - usar cuenta por defecto
        const signoGeneral = mapSignoComprobante(invoice.extras?.type);
        const signoContrapartida = signoGeneral === "H" ? "D" : "H"; // Opuesto al signo general
        
        // Calcular importes en origen y local
        const subtotalOrigen = parseFloat(invoice.extras?.subtotal_sin_iva || invoice.total_amount || 0); // En moneda de la factura
        const subtotalPesos = isDollarInvoice 
            ? subtotalOrigen * tipoDeCambio
            : subtotalOrigen;
        
        return {
            success: true,
            contrapartidas: [{
                cuentaContable: "53310",
                signo: signoContrapartida,
                importeLocal: subtotalPesos,
                importeOrigen: isDollarInvoice ? subtotalOrigen : subtotalPesos,
                descripcion: invoice.provider_business_name || 'Proveedor',
                maestro: "CCO", // Valor por defecto
                instancia: "3" // Valor por defecto
            }]
        };
    }

    // Obtener el signo general de la factura
    const signoGeneral = mapSignoComprobante(invoice.extras?.type);
    const signoContrapartida = signoGeneral === "H" ? "D" : "H"; // Opuesto al signo general
    
    const contrapartidas = [];
    
    for (const product of invoice.products) {
        // Obtener valores de imputations desde Xtract (ahora son obligatorios)
        const imputations = product.imputations || {};

        // Validar que el producto tenga los campos requeridos de imputations
        if (!imputations.cost_center) {
            const errorMessage = `Producto ${product.id || 'N/A'} (factura ${invoice.number || invoice.id}) no tiene cost_center en imputations. Factura NO enviada a IMAC.`;
            console.error(`❌ ${errorMessage}`);
            return {
                success: false,
                contrapartidas: [],
                error: errorMessage
            };
        }
        
        if (!imputations.auxiliar1) {
            const errorMessage = `Producto ${product.id || 'N/A'} (factura ${invoice.number || invoice.id}) no tiene auxiliar1 (maestro) en imputations. Factura NO enviada a IMAC.`;
            console.error(`❌ ${errorMessage}`);
            return {
                success: false,
                contrapartidas: [],
                error: errorMessage
            };
        }
        
        // auxiliar7 es opcional, si no existe se puede usar un valor por defecto o validar según necesidad
        // Por ahora lo dejamos como opcional y usamos un valor por defecto si no existe
        const instanciaFinal = imputations.auxiliar7 || "3"; // Valor por defecto si no existe
        
        // Calcular importes: origen en moneda de la factura, local en pesos
        const amountOrigen = parseFloat(product.amount || 0); // En moneda de la factura
        const importeLocalPesos = isDollarInvoice 
            ? amountOrigen * tipoDeCambio
            : amountOrigen;
        
        // Ignorar contrapartidas con importe 0 (no se envían a IMAC)
        if (importeLocalPesos === 0 || amountOrigen === 0) {
            console.log(`⚠️  Producto ${product.id || 'N/A'} tiene importe 0, se ignorará en las contrapartidas`);
            continue;
        }
        
        contrapartidas.push({
            cuentaContable: imputations.cost_center, // Usar cost_center de Xtract
            signo: signoContrapartida, // Opuesto al signo general de la factura
            importeLocal: importeLocalPesos.toFixed(2), // Siempre en pesos argentinos
            importeOrigen: (isDollarInvoice ? amountOrigen : importeLocalPesos).toFixed(2), // En moneda de la factura
            descripcion: (product.description || "").substring(0, 30), // Limite 30 caracteres
            maestro: imputations.auxiliar1, // Usar auxiliar1 de Xtract como maestro
            instancia: instanciaFinal // Usar auxiliar7 de Xtract (o valor por defecto)
        });
    }
    
    // Filtrar contrapartidas con importe 0 (no se envían a IMAC)
    const contrapartidasFiltradas = contrapartidas.filter(c => {
        const importeLocal = parseFloat(c.importeLocal);
        const importeOrigen = parseFloat(c.importeOrigen);
        return importeLocal !== 0 && importeOrigen !== 0;
    });
    
    return {
        success: true,
        contrapartidas: contrapartidasFiltradas
    };
}

/**
 * Formatea un CUIT agregando guiones en el formato estándar: XX-XXXXXXXX-X
 * @param {string} cuit - CUIT sin guiones o con guiones
 * @returns {string} CUIT formateado con guiones
 */
function formatearCuitConGuiones(cuit) {
    if (!cuit) return '';
    
    // Remover todos los guiones y espacios
    const cuitLimpio = cuit.trim().replace(/[-\s]/g, '');
    
    // Verificar que tenga 11 dígitos
    if (cuitLimpio.length !== 11) {
        return cuit; // Retornar original si no tiene formato válido
    }
    
    // Formatear: XX-XXXXXXXX-X
    return `${cuitLimpio.substring(0, 2)}-${cuitLimpio.substring(2, 10)}-${cuitLimpio.substring(10)}`;
}

/**
 * Remueve guiones y espacios de un CUIT, dejando solo los números
 * @param {string} cuit - CUIT con o sin guiones
 * @returns {string} CUIT solo con dígitos
 */
function limpiarCuitSinGuiones(cuit) {
    if (!cuit) return '';
    return cuit.toString().replace(/[-\s]/g, '');
}

/**
 * Verifica si un proveedor es eventual basándose en el tax_id (CUIT)
 * @param {string} providerTaxId - CUIT del proveedor
 * @param {string} providerBusinessName - Nombre del proveedor (para logs)
 * @returns {Object|null} Objeto con datos del proveedor eventual o null si no es eventual
 */
function esProveedorEventual(providerTaxId, providerBusinessName) {
    // Si no hay tax_id, no puede ser eventual
    if (!providerTaxId) {
        return null;
    }
    
    // Formatear el CUIT con guiones para comparar con el JSON
    const cuitFormateado = formatearCuitConGuiones(providerTaxId);
    
    // Buscar coincidencia por CUIT en el listado de eventuales
    for (const eventual of proveedoresEventuales) {
        // Solo considerar si tiene CUIT (no vacío)
        if (eventual.CUIT && eventual.CUIT.trim() !== '') {
            const eventualCuitFormateado = eventual.CUIT.trim();
            
            // Comparar CUITs formateados con guiones
            if (cuitFormateado === eventualCuitFormateado) {
                return {
                    nombre: eventual.Proveedor,
                    cuit: eventual.CUIT || "",
                    cuitSinGuiones: limpiarCuitSinGuiones(eventual.CUIT)
                };
            }
        }
    }
    
    return null;
}

/**
 * Mapea el CUIT del cliente a la división correspondiente en IMAC
 * @param {string} clientTaxId - CUIT del cliente
 * @returns {Object} Objeto con {success: boolean, division: string, error: string}
 */
function mapClientToDivision(clientTaxId) {
    if (!clientTaxId) {
        return { 
            success: false, 
            division: null, 
            error: 'CUIT del cliente no proporcionado' 
        };
    }
    
    // Normalizar el CUIT (remover guiones y espacios)
    const normalizedCuit = clientTaxId.replace(/[-\s]/g, '');
    
    // Buscar en el array de divisiones por CUIT
    for (const registro of divisionPorCuit) {
        // Solo considerar registros con CUIT válido (no "-")
        if (registro.CUIT && registro.CUIT !== '-') {
            const normalizedRegistroCuit = registro.CUIT.replace(/[-\s]/g, '');
            if (normalizedCuit === normalizedRegistroCuit) {
                const division = registro.División?.toString();
                console.log(`✅ CUIT cliente ${clientTaxId} mapeado a división ${division} (${registro.Sociedad})`);
                return { success: true, division: division };
            }
        }
    }
    
    // Si no se encuentra, retornar error
    const errorMessage = `❌ CUIT cliente ${clientTaxId} no encontrado en tabla de divisiones. División no existente.`;
    console.error(errorMessage);
    
    // Mostrar CUITs válidos disponibles
    const cuitValidos = divisionPorCuit
        .filter(r => r.CUIT && r.CUIT !== '-')
        .map(r => r.CUIT)
        .join(', ');
    if (cuitValidos) {
        console.error(`   CUITs válidos: ${cuitValidos}`);
    }
    
    return { 
        success: false, 
        division: null, 
        error: `CUIT cliente ${clientTaxId} no encontrado en tabla de divisiones` 
    };
}

/**
 * Mapea la moneda de Xtract al formato esperado por IMAC
 * @param {string} currency - Moneda de la factura (USD, ARS, EUR, etc.)
 * @returns {string} Código de moneda para IMAC
 */
function mapCurrency(currency) {
    const currencyMap = {
        'USD': 'DL',  // Dólar estadounidense
        'ARS': 'PS',  // Peso argentino
        'EUR': 'EU',  // Euro
        'BRL': 'BR'   // Real brasileño
    };
    
    return currencyMap[currency?.toUpperCase()] || 'PS'; // Default a pesos argentinos
}

/**
 * Obtiene la cotización basada en la moneda y el tipo de cambio
 * @param {Object} invoice - Objeto de factura de Xtract
 * @returns {number} Cotización para IMAC
 */
function getExchangeRate(invoice) {
    const currency = invoice.currency?.toUpperCase();
    
    // Si es peso argentino, cotización siempre es 1
    if (currency === 'ARS') {
        return 1;
    }
    
    // Para otras monedas, usar el tipo_de_cambio de extras
    const tipoDeCambio = parseFloat(invoice.extras?.tipo_de_cambio || 1);
    
    if (tipoDeCambio && tipoDeCambio > 0) {
        return tipoDeCambio;
    }
    
    // Fallback a 1 si no hay tipo de cambio válido
    console.warn(`⚠️  No se encontró tipo_de_cambio válido para moneda ${currency}, usando cotización 1`);
    return 1;
}

/**
 * Mapeo de impuestos de Xtract a formato IMAC
 * Usa el archivo mapeo_xtract_impuestos.json para obtener IMPE_IMPUESTO e CIMP_CATEGORIA_IMP
 */

/**
 * Mapea los impuestos de la factura desde el array taxes de Xtract
 * Usa el mapeo JSON para obtener IMPE_IMPUESTO e CIMP_CATEGORIA_IMP
 * 
 * Para facturas en dólares:
 * - importeGravadoOrigen = importe en dólares
 * - impuestoOrigen = impuesto en dólares
 * - importeGravadoLocal = importe en pesos (dólares × cotización)
 * - impuestoLocal = impuesto en pesos (dólares × cotización)
 * 
 * @param {Object} invoice - Objeto de factura de Xtract
 * @returns {Object} Objeto con impuestos mapeados y lista de impuestos no mapeados
 */
function mapImpuestos(invoice) {
    const impuestos = [];
    const impuestosNoMapeados = [];

    if (!invoice.taxes || !Array.isArray(invoice.taxes)) {
        return { impuestos, impuestosNoMapeados };
    }

    let subtotalSinIva = parseFloat(invoice.extras?.subtotal_sin_iva || 0);
    
    // Si subtotal_sin_iva es null o 0, calcularlo desde los productos
    if (subtotalSinIva === 0 && invoice.products && Array.isArray(invoice.products)) {
        subtotalSinIva = invoice.products.reduce((sum, product) => {
            return sum + parseFloat(product.amount || 0);
        }, 0);
        console.log(`ℹ️  Subtotal calculado desde productos: $${subtotalSinIva.toLocaleString()}`);
    }

    invoice.taxes.forEach(tax => {
        // Ignorar impuestos internos ya que forman parte del bruto
        if (tax.key === 'impuestos_internos') {
            console.log(`ℹ️  Ignorando impuesto interno: ${tax.key} (forma parte del bruto)`);
            return; // Continuar con el siguiente impuesto
        }
        
        const impuestoAmount = parseFloat(tax.amount || 0);
        
        // Calcular la tasa del impuesto
        let tasa = 0;
        if (subtotalSinIva > 0 && impuestoAmount > 0) {
            tasa = Math.round((impuestoAmount / subtotalSinIva) * 10000) / 100; // Redondear a 2 decimales
        }

        // Buscar el mapeo en el JSON usando la key de Xtract
        const taxMappingData = taxMapping[tax.key];
        
        if (taxMappingData) {
            // Determinar si es factura en dólares y calcular importes en moneda local
            const currency = invoice.currency?.toUpperCase();
            const isDollarInvoice = currency === 'USD';
            const tipoDeCambio = isDollarInvoice ? parseFloat(invoice.extras?.tipo_de_cambio || 1000) : 1;
            
            const importeGravadoLocal = subtotalSinIva * tipoDeCambio;
            const impuestoLocal = impuestoAmount * tipoDeCambio;
            
            impuestos.push({
                impuesto: taxMappingData.IMPE_IMPUESTO,
                categoria: taxMappingData.CIMP_CATEGORIA_IMP,
                importeGravadoOrigen: subtotalSinIva,
                importeGravadoLocal: importeGravadoLocal,
                impuestoOrigen: impuestoAmount,
                impuestoLocal: impuestoLocal,
                factor: 1,
                tasa: tasa
            });
            
            console.log(`✅ Impuesto mapeado: ${tax.key} -> ${taxMappingData.IMPE_IMPUESTO} (${taxMappingData.CIMP_CATEGORIA_IMP})`);
            if (isDollarInvoice) {
                console.log(`   $${impuestoAmount.toFixed(2)} USD ($${impuestoLocal.toFixed(2)} ARS @ ${tipoDeCambio})`);
            }
        } else {
            // Agregar a la lista de impuestos no mapeados
            impuestosNoMapeados.push({
                key: tax.key,
                amount: impuestoAmount,
                tasa: tasa
            });
            console.warn(`⚠️  No se encontró mapeo para el impuesto: ${tax.key}`);
        }
    });

    return { impuestos, impuestosNoMapeados };
}

/**
 * Formatea fecha para el formato IMAC (YYYYMMDD)
 */
function formatDateForImac(dateString) {
    if (!dateString || dateString === 'null' || dateString === 'undefined') return "";
    
    try {
        // Si la fecha viene en formato DD/MM/YYYY
        if (dateString.includes('/')) {
            const parts = dateString.split('/');
            if (parts.length !== 3) {
                console.warn(`⚠️  Formato de fecha inválido: ${dateString}`);
                return "";
            }
            
            const [day, month, year] = parts;
            
            // Validar que day, month y year sean válidos
            if (!day || !month || !year) {
                console.warn(`⚠️  Componentes de fecha faltantes: ${dateString}`);
                return "";
            }
            
            // Validar y corregir año si es necesario
            let correctedYear = year;
            if (year.length === 2) {
                // Si viene con 2 dígitos, asumir siglo 21
                correctedYear = `20${year}`;
            } else if (year.length === 4 && parseInt(year) < 1900) {
                // Si el año es menor a 1900, probablemente es un error de datos
                // Intentar corregir agregando 2000
                const shortYear = parseInt(year) % 100;
                correctedYear = `20${shortYear.toString().padStart(2, '0')}`;
                console.warn(`⚠️  Año inválido detectado: ${year}, corrigiendo a: ${correctedYear}`);
            }
            
            // Validar que la fecha sea válida
            const testDate = new Date(`${correctedYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
            if (isNaN(testDate.getTime())) {
                console.warn(`⚠️  Fecha inválida detectada: ${dateString}, usando fecha actual`);
                const now = new Date();
                const year = now.getFullYear();
                const month = String(now.getMonth() + 1).padStart(2, '0');
                const day = String(now.getDate()).padStart(2, '0');
                return `${year}${month}${day}`;
            }
            
            return `${correctedYear}${month.padStart(2, '0')}${day.padStart(2, '0')}`;
        }
        
        // Si la fecha viene en formato ISO (YYYY-MM-DD)
        if (dateString.includes('-') && !dateString.includes('T')) {
            const parts = dateString.split('-');
            if (parts.length !== 3) {
                console.warn(`⚠️  Formato ISO inválido: ${dateString}`);
                return "";
            }
            const [year, month, day] = parts;
            return `${year}${month.padStart(2, '0')}${day.padStart(2, '0')}`;
        }
        
        // Si la fecha viene en formato ISO con tiempo
        if (dateString.includes('T')) {
            const date = new Date(dateString);
            if (isNaN(date.getTime())) {
                console.warn(`⚠️  Fecha ISO con tiempo inválida: ${dateString}`);
                return "";
            }
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}${month}${day}`;
        }
        
        // Si no coincide con ningún formato conocido, intentar parsear como fecha
        const date = new Date(dateString);
        if (!isNaN(date.getTime())) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}${month}${day}`;
        }
        
        console.warn(`⚠️  Formato de fecha no reconocido: ${dateString}`);
        return "";
    } catch (error) {
        console.warn(`⚠️  Error formateando fecha: ${dateString}`, error.message);
        return "";
    }
}

/**
 * Parsea fechas provenientes de Xtract en múltiples formatos a objeto Date
 */
function parseXtractDateToDate(dateInput) {
	if (!dateInput) return null;
	try {
		// Si ya es Date
		if (Object.prototype.toString.call(dateInput) === '[object Date]') {
			return isNaN(dateInput.getTime()) ? null : dateInput;
		}
		const str = String(dateInput);
		// DD/MM/YYYY
		if (str.includes('/')) {
			const [dd, mm, yyyy] = str.split('/');
			if (!dd || !mm || !yyyy) return null;
			const year = yyyy.length === 2 ? Number(`20${yyyy}`) : Number(yyyy);
			const monthIndex = Number(mm) - 1;
			const day = Number(dd);
			const d = new Date(year, monthIndex, day);
			return isNaN(d.getTime()) ? null : d;
		}
		// YYYYMMDD
		if (/^\d{8}$/.test(str)) {
			const year = Number(str.slice(0, 4));
			const monthIndex = Number(str.slice(4, 6)) - 1;
			const day = Number(str.slice(6, 8));
			const d = new Date(year, monthIndex, day);
			return isNaN(d.getTime()) ? null : d;
		}
		// ISO con o sin tiempo
		const d = new Date(str);
		return isNaN(d.getTime()) ? null : d;
	} catch {
		return null;
	}
}

/**
 * Regla: si hoy es día 10 o antes, restar 1 mes a la fecha enviada a IMAC.
 * En caso contrario, mantener la fecha original.
 */
function computeFechaWithMonthlyRule(invoiceDate) {
	const today = new Date();
	const currentDay = today.getDate();
	// Si es 11 o más, mantener como está
	if (currentDay >= 11) {
		return formatDateForImac(invoiceDate);
	}
	// Día 10 o antes: restar 1 mes
	const parsed = parseXtractDateToDate(invoiceDate);
	if (!parsed) {
		// Si no se pudo parsear, usar el formateo directo como fallback
		return formatDateForImac(invoiceDate);
	}
	const adjusted = new Date(parsed.getFullYear(), parsed.getMonth() - 1, parsed.getDate());
	// Pasar ISO para que formatDateForImac tome la rama con 'T'
	return formatDateForImac(adjusted.toISOString());
}

/**
 * Calcula la fecha contable (IMAC.fecha) a partir de:
 * - invoice.date (fecha del comprobante)
 * - invoice.created_at (fecha de recepción)
 *
 * Reglas:
 * - Si ambas fechas son del mismo mes y año => fecha = invoice.date
 * - Si created_at es del mes siguiente al de date:
 *   - Si día(created_at) <= 10 => fecha = invoice.date
 *   - Si día(created_at)  > 10 => fecha = invoice.created_at
 * - En otros casos => usar invoice.created_at como candidato
 *
 * Validaciones (clamp):
 * - Si fecha < invoice.date => fecha = invoice.date
 * - Si fecha > invoice.created_at => fecha = invoice.created_at
 *
 * Retorna formateado YYYYMMDD.
 */
function computeFechaContable(dateStr, createdAtStr) {
	// Parseo robusto de ambas fechas
	const provDate = parseXtractDateToDate(dateStr);
	const recvDate = parseXtractDateToDate(createdAtStr);

	// Fallbacks si alguna falta
	if (!provDate && !recvDate) {
		return formatDateForImac(dateStr || createdAtStr || "");
	}
	if (!provDate) {
		return formatDateForImac(recvDate.toISOString());
	}
	if (!recvDate) {
		return formatDateForImac(provDate.toISOString());
	}

	// Normalizar (usar solo Y-M-D)
	const prov = new Date(provDate.getFullYear(), provDate.getMonth(), provDate.getDate());
	const recv = new Date(recvDate.getFullYear(), recvDate.getMonth(), recvDate.getDate());

	// Caso especial: si la recepción es anterior a la fecha del comprobante,
	// la fecha contable NO puede quedar anterior al comprobante.
	// En este caso devolvemos la fecha del comprobante.
	if (recv < prov) {
		return formatDateForImac(prov.toISOString());
	}

	let candidate = recv; // por defecto

	const sameMonthAndYear = (prov.getFullYear() === recv.getFullYear()) && (prov.getMonth() === recv.getMonth());
	if (sameMonthAndYear) {
		candidate = prov;
	} else {
		// ¿recv es el mes siguiente a prov? (considerando diciembre -> enero)
		const isNextMonthSameYear = (recv.getFullYear() === prov.getFullYear()) && (recv.getMonth() === prov.getMonth() + 1);
		const isNextMonthCrossYear = (prov.getMonth() === 11) && (recv.getMonth() === 0) && (recv.getFullYear() === prov.getFullYear() + 1);

		if (isNextMonthSameYear || isNextMonthCrossYear) {
			const recvDay = recv.getDate();
			candidate = recvDay <= 10 ? prov : recv;
		}
		// Si no es mismo mes ni mes siguiente, candidate queda como recv
	}

	// Validaciones (clamp entre prov y recv)
	if (candidate < prov) candidate = prov;
	if (candidate > recv) candidate = recv;

	return formatDateForImac(candidate.toISOString());
}

/**
 * Calcula fechaRecepcion garantizando que nunca sea anterior a la fecha del comprobante.
 * FR = max( created_at, date ) a nivel de día.
 */
function computeFechaRecepcionClamped(dateStr, createdAtStr) {
	const provDate = parseXtractDateToDate(dateStr);
	const recvDate = parseXtractDateToDate(createdAtStr);

	// Si faltan ambas, no se puede calcular
	if (!provDate && !recvDate) {
		return formatDateForImac(dateStr || createdAtStr || "");
	}
	// Si falta recepción, usar proveedor
	if (!recvDate) {
		return formatDateForImac(provDate.toISOString());
	}
	// Si falta proveedor, usar recepción
	if (!provDate) {
		return formatDateForImac(recvDate.toISOString());
	}

	// Normalizar a Y-M-D
	const prov = new Date(provDate.getFullYear(), provDate.getMonth(), provDate.getDate());
	const recv = new Date(recvDate.getFullYear(), recvDate.getMonth(), recvDate.getDate());

	// FR = max(recv, prov)
	const candidate = recv < prov ? prov : recv;
	return formatDateForImac(candidate.toISOString());
}
/**
 * Formatea un CUIT agregando guiones en las posiciones correctas
 * @param {string} cuit - CUIT sin guiones (ej: "30639453738")
 * @returns {string} CUIT con guiones (ej: "30-63945373-8")
 */
function formatCuitWithDashes(cuit) {
    if (!cuit || typeof cuit !== 'string') {
        return cuit;
    }
    
    // Remover cualquier guión existente
    const cleanCuit = cuit.replace(/-/g, '');
    
    // Verificar que tenga 11 dígitos
    if (cleanCuit.length !== 11) {
        console.warn(`⚠️  CUIT inválido (debe tener 11 dígitos): ${cuit}`);
        return cuit; // Retornar original si no es válido
    }
    
    // Formatear con guiones: XX-XXXXXXXX-X
    const formattedCuit = `${cleanCuit.slice(0, 2)}-${cleanCuit.slice(2, 10)}-${cleanCuit.slice(10)}`;
    
    return formattedCuit;
}

/**
 * Busca el proveedor en iMac usando el CUIT
 * @param {string} cuit - CUIT del proveedor (con o sin guiones)
 * @returns {Promise<string>} ID del proveedor en iMac
 */
async function buscarProveedorEnImac(cuit) {
    // Formatear CUIT con guiones para la consulta
    const formattedCuit = formatCuitWithDashes(cuit);
    
    try {
        console.log(`🔍 Buscando proveedor en iMac con CUIT: ${formattedCuit}`);
        
        const response = await axios.get(`${config.targetApi.baseUrl}/api/requests/buscar/proveedores.json?cuit=${formattedCuit}&token=${config.targetApi.token}`, {
            timeout: config.request.timeout
        });

        if (response.data && response.data.response && response.data.response.length > 0) {
            const proveedor = response.data.response[0];
            console.log(`✅ Proveedor encontrado: ${proveedor.nombre} (ID: ${proveedor.id})`);
            return proveedor.id;
        }
        
        console.log(`❌ Proveedor no encontrado en iMac con CUIT: ${formattedCuit}`);
        return null; // No usar valor por defecto
    } catch (error) {
        console.warn(`❌ Error buscando proveedor con CUIT ${formattedCuit}:`, error.message);
        return null; // No usar valor por defecto en caso de error
    }
}

/**
 * Mapea el tipo de comprobante de Xtract a iMac
 * @param {string} xtractType - Tipo de comprobante de Xtract
 * @returns {string} Tipo de comprobante para iMac
 */
function mapTipoComprobante(xtractType) {
    const tipoMapping = {
        'factura': 'FCP',
        'nota_de_credito': 'CCP',
        'nota_de_debito': 'DCP'
    };
    
    return tipoMapping[xtractType] || 'FCP'; // FCP por defecto si no se encuentra el tipo
}

/**
 * Mapea el signo del comprobante basándose en el tipo de Xtract
 * @param {string} xtractType - Tipo de comprobante de Xtract
 * @returns {string} Signo del comprobante para iMac
 */
function mapSignoComprobante(xtractType) {
    // H = Nota de débito, factura
    // D = Nota de crédito
    if (xtractType === 'nota_de_credito') {
        return 'D';
    }
    
    // Para factura y nota_de_debito (y cualquier otro tipo)
    return 'H';
}

/**
 * Mapea la referencia del proveedor concatenando subtype + punto_de_venta + number
 * @param {Object} invoice - Objeto de factura de Xtract
 * @returns {string} Referencia del proveedor concatenada
 */
function mapReferenciaProveedor(invoice) {
    const tipo = mapTipoComprobante(invoice.extras?.type);
    const subtype = invoice.extras?.subtype || '';
    const puntoDeVenta = invoice.extras?.punto_de_venta || '';
	const number = invoice.number || '';
    
    // Obtener la primera letra del subtype para usar como prefijo
	const prefijoLetra = subtype && subtype.length > 0 ? subtype.charAt(0) : 'A';
	const isSubtypeNotSpecified = subtype === 'not_specified';
	
	// Normalizar número de documento: si viene como "00003-002501", tomar solo la parte derecha y dejar solo dígitos
	const numberStr = String(number);
	const numeroBase = (numberStr.includes('-') ? numberStr.split('-').pop() : numberStr).replace(/\D/g, '');
    
    // Si es FCP (factura), formatear con primera letra del subtype + 4 dígitos para punto de venta + 8 dígitos para número
    if (tipo === 'FCP') {
		// Derivar punto de venta: usar extras.punto_de_venta si está, sino extraer del lado izquierdo de invoice.number
		let puntoVentaStr = String(puntoDeVenta || '').trim();
		if (!puntoVentaStr) {
			const leftSide = numberStr.includes('-') ? numberStr.split('-')[0] : '';
			puntoVentaStr = leftSide.replace(/\D/g, '');
		}
		// Extraer solo dígitos del punto de venta
		puntoVentaStr = puntoVentaStr.replace(/\D/g, '');
		// Tomar solo los últimos 4 dígitos del punto de venta y rellenar con ceros a la izquierda si tiene menos de 4
		// Si tiene más de 4 dígitos, tomar solo los últimos 4
		// Si tiene menos de 4 dígitos, rellenar con ceros a la izquierda
        const puntoVentaFormateado = puntoVentaStr.length > 4 
            ? puntoVentaStr.slice(-4)  // Tomar últimos 4 dígitos si tiene más de 4
            : puntoVentaStr.padStart(4, '0');  // Rellenar con ceros si tiene menos de 4
        
		const numeroFormateado = String(numeroBase).padStart(8, '0');
		// Si subtype es "not_specified", no incluir la letra inicial
		return isSubtypeNotSpecified 
			? `${puntoVentaFormateado}${numeroFormateado}`
			: `${prefijoLetra}${puntoVentaFormateado}${numeroFormateado}`;
    }
    
    // Para otros tipos (CCP, DCP), usar formato similar pero también limitar punto de venta a 4 dígitos
	// Derivar punto de venta: usar extras.punto_de_venta si está, sino extraer del lado izquierdo de invoice.number
	let puntoVentaStr = String(puntoDeVenta || '').trim();
	if (!puntoVentaStr) {
		const leftSide = numberStr.includes('-') ? numberStr.split('-')[0] : '';
		puntoVentaStr = leftSide.replace(/\D/g, '');
	}
	// Extraer solo dígitos del punto de venta
	puntoVentaStr = puntoVentaStr.replace(/\D/g, '');
	// Tomar solo los últimos 4 dígitos del punto de venta y rellenar con ceros a la izquierda si tiene menos de 4
	const puntoVentaFormateado = puntoVentaStr.length > 4 
		? puntoVentaStr.slice(-4)  // Tomar últimos 4 dígitos si tiene más de 4
		: puntoVentaStr.padStart(4, '0');  // Rellenar con ceros si tiene menos de 4
	
	const numeroFormateado = String(numeroBase).padStart(8, '0');
	const referencia = `${subtype}${puntoVentaFormateado}${numeroFormateado}`;
    
    // Si no hay datos, usar fallback con el ID
    if (!referencia.trim()) {
        return `${prefijoLetra}${String(invoice.id).padStart(11, '0')}`;
    }
    
    return referencia;
}

/**
 * Descarga un archivo desde una URL y lo sube como adjunto a IMAC
 * @param {string} documentUrl - URL del documento en S3
 * @param {string} imacId - ID del comprobante en IMAC
 * @returns {Promise<Object>} Resultado de la operación
 */
async function uploadAttachmentToImac(documentUrl, imacId) {
    if (!documentUrl) {
        console.log(`ℹ️  No hay documento para subir (document_url vacío)`);
        return { success: false, error: 'No hay document_url' };
    }

    if (!imacId) {
        console.log(`ℹ️  No hay ID de IMAC para subir el adjunto`);
        return { success: false, error: 'No hay ID de IMAC' };
    }

    let tempFilePath = null;

    try {
        console.log(`📎 Descargando archivo desde: ${documentUrl}`);
        
        // Descargar el archivo desde S3
        const fileResponse = await axios.get(documentUrl, {
            responseType: 'stream',
            timeout: config.request.timeout
        });

        // Crear un archivo temporal
        const tempDir = os.tmpdir();
        const fileName = path.basename(new URL(documentUrl).pathname.split('?')[0]) || `attachment_${imacId}.pdf`;
        tempFilePath = path.join(tempDir, fileName);

        // Guardar el archivo temporalmente
        const writer = fs.createWriteStream(tempFilePath);
        fileResponse.data.pipe(writer);

        await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });

        console.log(`✅ Archivo descargado temporalmente: ${tempFilePath}`);

        // Crear FormData y agregar el archivo
        const formData = new FormData();
        formData.append('attachment', fs.createReadStream(tempFilePath));

        // Construir URL del endpoint de IMAC
        const uploadUrl = `${config.targetApi.baseUrl}/api/requests/adjuntar/imac-comprobantes-proveedores/${imacId}?token=${config.targetApi.token}`;

        console.log(`📤 Subiendo archivo a IMAC (ID: ${imacId})...`);
        console.log(`   - Archivo: ${fileName}`);
        console.log(`   - Tamaño: ${fs.statSync(tempFilePath).size} bytes`);

        // Subir el archivo a IMAC
        const uploadResponse = await axios.post(uploadUrl, formData, {
            headers: {
                ...formData.getHeaders()
            },
            maxBodyLength: Infinity,
            timeout: config.request.timeout
        });

        // Verificar el estado de la respuesta
        const statusCode = uploadResponse.status;
        const isSuccess = statusCode === 200 || statusCode === 201;

        if (isSuccess) {
            console.log(`✅ Archivo enviado correctamente a IMAC`);
            console.log(`   - ID de IMAC: ${imacId}`);
            console.log(`   - Archivo: ${fileName}`);
            console.log(`   - Estado HTTP: ${statusCode} OK`);
            if (uploadResponse.data) {
                console.log(`   - Respuesta: ${JSON.stringify(uploadResponse.data)}`);
            }
        } else {
            console.warn(`⚠️  Archivo subido con estado inesperado: ${statusCode}`);
            console.log(`   - ID de IMAC: ${imacId}`);
            console.log(`   - Archivo: ${fileName}`);
        }

        return {
            success: isSuccess,
            response: uploadResponse.data,
            statusCode: statusCode
        };

    } catch (error) {
        const statusCode = error.response?.status;
        const errorMessage = error.response?.data?.message || error.message || 'Error desconocido';
        
        console.error(`❌ Error subiendo adjunto a IMAC`);
        console.error(`   - ID de IMAC: ${imacId}`);
        console.error(`   - Archivo: ${fileName || 'N/A'}`);
        if (statusCode) {
            console.error(`   - Estado HTTP: ${statusCode}`);
        }
        console.error(`   - Error: ${errorMessage}`);
        
        if (error.response?.data) {
            console.error(`   - Detalles: ${JSON.stringify(error.response.data)}`);
        }
        
        return {
            success: false,
            error: errorMessage,
            statusCode: statusCode
        };
    } finally {
        // Limpiar archivo temporal si existe
        if (tempFilePath && fs.existsSync(tempFilePath)) {
            try {
                fs.unlinkSync(tempFilePath);
                console.log(`🗑️  Archivo temporal eliminado: ${tempFilePath}`);
            } catch (cleanupError) {
                console.warn(`⚠️  No se pudo eliminar archivo temporal: ${cleanupError.message}`);
            }
        }
    }
}

/**
 * Extrae el ID de IMAC de la respuesta
 * @param {Object} responseData - Datos de la respuesta de IMAC
 * @returns {string|null} ID de IMAC o null si no se encuentra
 */
function extractImacIdFromResponse(responseData) {
    if (!responseData) return null;

    // Intentar diferentes ubicaciones donde IMAC puede devolver el ID
    if (responseData.response?.data?.id) {
        return String(responseData.response.data.id);
    }
    if (responseData.response?.id) {
        return String(responseData.response.id);
    }
    if (responseData.id) {
        return String(responseData.id);
    }
    if (responseData.data?.id) {
        return String(responseData.data.id);
    }

    return null;
}

/**
 * Habilita/activa un comprobante en IMAC
 * @param {string} imacId - ID del comprobante en IMAC
 * @returns {Promise<Object>} Resultado de la operación
 */
async function habilitarComprobanteImac(imacId) {
    if (!imacId) {
        console.log(`ℹ️  No hay ID de IMAC para habilitar el comprobante`);
        return { success: false, error: 'No hay ID de IMAC' };
    }

    try {
        const enableUrl = `${config.targetApi.baseUrl}/api/requests/editar/habilitar-comprobante-imac/${imacId}.json?token=${config.targetApi.token}`;

        console.log(`🔓 Habilitando comprobante en IMAC (ID: ${imacId})...`);

        const response = await axios.post(enableUrl, {}, {
            headers: {
                'Content-Type': 'application/json'
            },
            maxBodyLength: Infinity,
            timeout: config.request.timeout
        });

        // Verificar el estado de la respuesta
        const statusCode = response.status;
        const isSuccess = statusCode === 200 || statusCode === 201;

        if (isSuccess) {
            console.log(`✅ Comprobante habilitado correctamente en IMAC`);
            console.log(`   - ID de IMAC: ${imacId}`);
            console.log(`   - Estado HTTP: ${statusCode} OK`);
            if (response.data) {
                console.log(`   - Respuesta: ${JSON.stringify(response.data)}`);
            }
        } else {
            console.warn(`⚠️  Comprobante habilitado con estado inesperado: ${statusCode}`);
            console.log(`   - ID de IMAC: ${imacId}`);
        }

        return {
            success: isSuccess,
            response: response.data,
            statusCode: statusCode
        };

    } catch (error) {
        const statusCode = error.response?.status;
        const errorMessage = error.response?.data?.message || error.message || 'Error desconocido';
        
        console.error(`❌ Error habilitando comprobante en IMAC`);
        console.error(`   - ID de IMAC: ${imacId}`);
        if (statusCode) {
            console.error(`   - Estado HTTP: ${statusCode}`);
        }
        console.error(`   - Error: ${errorMessage}`);
        
        if (error.response?.data) {
            console.error(`   - Detalles: ${JSON.stringify(error.response.data)}`);
        }
        
        return {
            success: false,
            error: errorMessage,
            statusCode: statusCode
        };
    }
}

/**
 * Función principal para extraer, transformar y enviar datos
 */
async function extractTransformAndSend(sourceEndpoint, targetEndpoint, mappingFunction, options = {}) {
    console.log('🚀 Iniciando proceso de extracción, transformación y envío...\n');
    
    try {
        // 1. Extraer datos del origen
        console.log('📥 Extrayendo datos del endpoint de origen...');
        const sourceResponse = await axios.get(sourceEndpoint, {
            headers: {
                'Authorization': `Bearer ${config.sourceApi.token}`,
                'Content-Type': 'application/json',
                ...options.headers
            },
            timeout: options.timeout || config.request.timeout,
            maxBodyLength: config.sourceApi.maxBodyLength
        });

        if (!sourceResponse.data) {
            throw new Error('No se recibieron datos del endpoint de origen');
        }

        // Detectar si es un objeto individual o un array
        const isIndividualInvoice = sourceResponse.data.id && !sourceResponse.data.data;
        const recordCount = isIndividualInvoice ? 1 : (sourceResponse.data.data?.length || 0);
        
        console.log(`✅ Datos extraídos exitosamente: ${recordCount} registros`);

        // 2. Transformar datos usando la función de mapeo
        console.log('🔄 Transformando datos...');
        
        // Si es un objeto individual, envolverlo en el formato esperado
        const dataToTransform = isIndividualInvoice 
            ? { data: [sourceResponse.data] }
            : sourceResponse.data;
            
        const mappingResult = await mappingFunction(dataToTransform);
        
        // Manejar tanto el formato antiguo (array) como el nuevo (objeto con mappedInvoices)
        const transformedData = Array.isArray(mappingResult) 
            ? mappingResult 
            : mappingResult.mappedInvoices;
            
        if (!transformedData || transformedData.length === 0) {
            console.log('⚠️  No hay datos para enviar a IMAC (todas las facturas pueden tener discrepancias)');
            return {
                success: true,
                summary: {
                    total: recordCount,
                    successful: 0,
                    failed: 0,
                    skipped: recordCount
                },
                sentResults: [],
                skippedInvoices: recordCount,
                timestamp: new Date().toISOString()
            };
        }

        console.log(`✅ Datos transformados: ${transformedData.length} registros`);
        
        // Mostrar impuestos no mapeados si los hay
        if (mappingResult.unmappedTaxes && mappingResult.unmappedTaxes.length > 0) {
            console.log('\n⚠️  IMPUESTOS NO MAPEADOS:');
            console.log('=' .repeat(80));
            mappingResult.unmappedTaxes.forEach(invoiceUnmapped => {
                console.log(`📄 Factura ${invoiceUnmapped.invoiceNumber || invoiceUnmapped.invoiceId}:`);
                invoiceUnmapped.unmappedTaxes.forEach(tax => {
                    console.log(`   - Key: "${tax.key}" | Monto: $${tax.amount} | Tasa: ${tax.tasa}%`);
                });
            });
            console.log('=' .repeat(80));
            console.log('💡 Agregar estos impuestos al archivo mapeo_xtract_impuestos.json para incluirlos en el envío a IMAC');
        }

        // 3. Enviar datos al destino
        console.log('📤 Enviando datos al endpoint de destino...');
        const sentResults = [];

        for (const item of transformedData) {
            // Guardar metadata antes de limpiarla
            const xtractId = item.__xtractId;
            const xtractNumber = item.__xtractNumber;
            const documentUrl = item.__documentUrl;
            
            // Limpiar campos internos antes de enviar a IMAC
            delete item.__xtractId;
            delete item.__xtractNumber;
            delete item.__documentUrl;
            
            try {
                // Log completo del objeto que se enviará a IMAC
                console.log('\n' + '='.repeat(80));
                console.log(`📤 ENVIANDO FACTURA A IMAC`);
                console.log('='.repeat(80));
                console.log(`📋 Información de la factura:`);
                console.log(`   - Xtract ID: ${xtractId || 'N/A'}`);
                console.log(`   - Número: ${xtractNumber || 'N/A'}`);
                console.log(`   - Referencia: ${item.referenciaProveedor || 'N/A'}`);
                console.log(`   - URL: ${targetEndpoint}`);
                console.log(`   - Token: ${config.targetApi.token}`);
                
                // Construir headers finales (sin Authorization ni Cookie, el token va en la URL)
                const filteredHeaders = { ...options.headers };
                delete filteredHeaders.Authorization;
                delete filteredHeaders.authorization;
                delete filteredHeaders.Cookie;
                delete filteredHeaders.cookie;
                
                const finalHeaders = {
                    'Content-Type': 'application/json',
                    ...filteredHeaders
                };
                
                console.log('\n📋 HEADERS QUE SE ENVIARÁN:');
                console.log(JSON.stringify(finalHeaders, null, 2));
                console.log('\n📦 OBJETO COMPLETO QUE SE ENVIARÁ A IMAC:');
                console.log(JSON.stringify(item, null, 2));
                console.log('='.repeat(80) + '\n');
                
                const targetResponse = await axios.post(targetEndpoint, item, {
                    headers: finalHeaders,
                    timeout: options.timeout || config.request.timeout
                });

                // Verificar si IMAC devolvió errores en la respuesta
                // IMAC puede devolver errores en diferentes estructuras
                function findErrorsInResponse(data) {
                    if (!data) return [];
                    
                    // Buscar errores en diferentes ubicaciones comunes
                    if (data.errores && Array.isArray(data.errores) && data.errores.length > 0) {
                        return data.errores;
                    }
                    if (data.response?.errores && Array.isArray(data.response.errores) && data.response.errores.length > 0) {
                        return data.response.errores;
                    }
                    if (data.response?.response?.errores && Array.isArray(data.response.response.errores) && data.response.response.errores.length > 0) {
                        return data.response.response.errores;
                    }
                    
                    return [];
                }
                
                const foundErrors = findErrorsInResponse(targetResponse.data);
                const hasErrors = foundErrors.length > 0;
                
                if (hasErrors) {
                    // IMAC aceptó la petición pero devolvió errores de validación
                    const errorText = foundErrors.join('; ');
                    const errorMessage = `Error al insertar en IMAC: ${errorText}`;
                    
                    console.error(`❌ Error en IMAC para ${item.referenciaProveedor || 'N/A'}: ${errorText}`);
                    
                    // Actualizar Xtract con el error
                    if (xtractId) {
                        const updateResult = await updateXtractInvoiceWithError(xtractId, errorMessage);
                        if (updateResult.success) {
                            console.log(`✅ Factura ${xtractNumber || 'N/A'} actualizada en Xtract como 'with_errors'`);
                        } else {
                            console.error(`❌ Error actualizando factura en Xtract:`, updateResult.error);
                        }
                    }
                    
                    sentResults.push({
                        success: false,
                        invoice: item.referenciaProveedor || 'N/A',
                        error: errorMessage,
                        response: targetResponse.data,
                        xtractId: xtractId,
                        timestamp: new Date().toISOString()
                    });
                } else {
                    // Éxito
                    const imacId = extractImacIdFromResponse(targetResponse.data);
                    
                    sentResults.push({
                        success: true,
                        invoice: item.referenciaProveedor || 'N/A',
                        response: targetResponse.data,
                        xtractId: xtractId,
                        imacId: imacId,
                        timestamp: new Date().toISOString()
                    });

                    console.log(`✅ ${item.referenciaProveedor || 'N/A'} enviado exitosamente`);
                    
                    // Actualizar Xtract con el estado in_progress y el IMAC ID
                    if (xtractId && imacId) {
                        const updateResult = await updateXtractInvoiceWithSuccess(xtractId, imacId);
                        if (updateResult.success) {
                            console.log(`✅ Factura ${xtractNumber || 'N/A'} actualizada en Xtract como 'in_progress' con IMAC ID: ${imacId}`);
                        } else {
                            console.error(`❌ Error actualizando factura ${xtractNumber || 'N/A'} en Xtract:`, updateResult.error);
                        }
                    } else if (xtractId && !imacId) {
                        console.warn(`⚠️  No se pudo actualizar Xtract: ID de IMAC no encontrado en la respuesta`);
                    }
                    
                    // Subir adjunto si hay document_url y ID de IMAC
                    if (documentUrl && imacId) {
                        console.log(`📎 Intentando subir adjunto para factura ${xtractNumber || 'N/A'} (IMAC ID: ${imacId})...`);
                        const uploadResult = await uploadAttachmentToImac(documentUrl, imacId);
                        
                        if (uploadResult.success) {
                            console.log(`✅ Adjunto subido exitosamente para factura ${xtractNumber || 'N/A'}`);
                            if (uploadResult.statusCode) {
                                console.log(`   - Estado HTTP: ${uploadResult.statusCode} OK`);
                            }
                            
                            // Habilitar el comprobante después de subir el adjunto
                            console.log(`🔓 Habilitando comprobante para factura ${xtractNumber || 'N/A'} (IMAC ID: ${imacId})...`);
                            const enableResult = await habilitarComprobanteImac(imacId);
                            
                            if (enableResult.success) {
                                console.log(`✅ Comprobante habilitado exitosamente para factura ${xtractNumber || 'N/A'}`);
                                if (enableResult.statusCode) {
                                    console.log(`   - Estado HTTP: ${enableResult.statusCode} OK`);
                                }
                            } else {
                                console.warn(`⚠️  No se pudo habilitar comprobante para factura ${xtractNumber || 'N/A'}`);
                                console.warn(`   - Error: ${enableResult.error}`);
                                if (enableResult.statusCode) {
                                    console.warn(`   - Estado HTTP: ${enableResult.statusCode}`);
                                }
                                // No marcamos como error porque la factura y el adjunto ya se enviaron exitosamente
                            }
                        } else {
                            console.warn(`⚠️  No se pudo subir adjunto para factura ${xtractNumber || 'N/A'}`);
                            console.warn(`   - Error: ${uploadResult.error}`);
                            if (uploadResult.statusCode) {
                                console.warn(`   - Estado HTTP: ${uploadResult.statusCode}`);
                            }
                            // No marcamos como error porque la factura ya se envió exitosamente
                        }
                    } else if (documentUrl && !imacId) {
                        console.warn(`⚠️  No se pudo subir adjunto: ID de IMAC no encontrado en la respuesta`);
                    } else if (!documentUrl && imacId) {
                        // Si no hay document_url pero sí hay ID de IMAC, habilitar el comprobante de todas formas
                        console.log(`🔓 Habilitando comprobante para factura ${xtractNumber || 'N/A'} (IMAC ID: ${imacId})...`);
                        const enableResult = await habilitarComprobanteImac(imacId);
                        
                        if (enableResult.success) {
                            console.log(`✅ Comprobante habilitado exitosamente para factura ${xtractNumber || 'N/A'}`);
                        } else {
                            console.warn(`⚠️  No se pudo habilitar comprobante para factura ${xtractNumber || 'N/A'}: ${enableResult.error}`);
                        }
                    }
                }

            } catch (error) {
                // Error de conexión o HTTP
                const errorMessage = `Error al insertar en IMAC: ${error.response?.data?.message || error.response?.data || error.message}`;
                
                console.error(`❌ Error enviando ${item.referenciaProveedor || 'N/A'}:`, error.message);
                
                // Actualizar Xtract con el error
                if (xtractId) {
                    const updateResult = await updateXtractInvoiceWithError(xtractId, errorMessage);
                    if (updateResult.success) {
                        console.log(`✅ Factura ${xtractNumber || 'N/A'} actualizada en Xtract como 'with_errors'`);
                    } else {
                        console.error(`❌ Error actualizando factura en Xtract:`, updateResult.error);
                    }
                }
                
                sentResults.push({
                    success: false,
                    invoice: item.referenciaProveedor || 'N/A',
                    error: errorMessage,
                    timestamp: new Date().toISOString()
                });
            }
        }

        // 4. Resumen de resultados
        const successful = sentResults.filter(r => r.success);
        const failed = sentResults.filter(r => !r.success);

        const result = {
            success: true,
            summary: {
                total: transformedData.length,
                successful: successful.length,
                failed: failed.length
            },
            sentResults,
            timestamp: new Date().toISOString()
        };

        console.log('\n📊 Resumen del proceso:');
        console.log(`   Total: ${result.summary.total}`);
        console.log(`   Exitosos: ${result.summary.successful}`);
        console.log(`   Fallidos: ${result.summary.failed}`);

        return result;

    } catch (error) {
        console.error('❌ Error durante el proceso:', error.message);
        
        if (error.response) {
            console.error('📊 Respuesta del servidor:', error.response.status, error.response.statusText);
            console.error('📄 Datos de error:', error.response.data);
        }

        return {
            success: false,
            error: error.message,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Actualizar estado de factura en Xtract cuando el envío es exitoso
 * @param {string} invoiceId - ID de la factura en Xtract
 * @param {string} imacId - ID de la factura en IMAC
 * @returns {Promise<Object>} Resultado de la actualización
 */
async function updateXtractInvoiceWithSuccess(invoiceId, imacId) {
    try {
        const updateData = {
            accounted: "in_progress",
            integration_response: {
                imac_id: imacId,
                status: "sent",
                message: `Factura enviada exitosamente a IMAC con ID: ${imacId}`
            }
        };

        console.log(`🔄 Actualizando factura ${invoiceId} en Xtract como 'in_progress'...`);
        console.log(`   - IMAC ID: ${imacId}`);

        const response = await axios.put(
            `${config.xtractApi.url}/${invoiceId}`,
            updateData,
            {
                headers: {
                    'Authorization': `Bearer ${config.xtractApi.token}`,
                    'Content-Type': 'application/json'
                },
                timeout: config.request.timeout
            }
        );

        console.log(`✅ Factura ${invoiceId} actualizada en Xtract exitosamente (in_progress)`);
        return {
            success: true,
            status: response.status,
            data: response.data,
            timestamp: new Date().toISOString()
        };

    } catch (error) {
        console.error(`❌ Error actualizando factura ${invoiceId} en Xtract:`, error.message);
        
        if (error.response) {
            console.error(`   - Status: ${error.response.status} ${error.response.statusText}`);
            console.error(`   - Data:`, JSON.stringify(error.response.data, null, 2));
        }

        return {
            success: false,
            error: error.message,
            status: error.response?.status,
            data: error.response?.data,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Actualizar estado de factura en Xtract marcándola como with_errors
 * @param {string} invoiceId - ID de la factura en Xtract
 * @param {string} errorMessage - Mensaje detallado del error
 * @returns {Promise<Object>} Resultado de la actualización
 */
async function updateXtractInvoiceWithError(invoiceId, errorMessage) {
    try {
        const updateData = {
            accounted: "with_errors",
            message: errorMessage,
            integration_response: {
                message: errorMessage
            }
        };

        console.log(`🔄 Actualizando factura ${invoiceId} en Xtract con error...`);
        console.log(`   - Mensaje: ${errorMessage}`);

        const response = await axios.put(
            `${config.xtractApi.url}/${invoiceId}`,
            updateData,
            {
                headers: {
                    'Authorization': `Bearer ${config.xtractApi.token}`,
                    'Content-Type': 'application/json'
                },
                timeout: config.request.timeout
            }
        );

        console.log(`✅ Factura ${invoiceId} actualizada en Xtract exitosamente`);
        return {
            success: true,
            status: response.status,
            data: response.data,
            timestamp: new Date().toISOString()
        };

    } catch (error) {
        console.error(`❌ Error actualizando factura ${invoiceId} en Xtract:`, error.message);
        
        if (error.response) {
            console.error(`   - Status: ${error.response.status} ${error.response.statusText}`);
            console.error(`   - Data:`, JSON.stringify(error.response.data, null, 2));
        }

        return {
            success: false,
            error: error.message,
            status: error.response?.status,
            data: error.response?.data,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Función para loggear discrepancias después del envío a IMAC
 * @param {Object} invoice - Objeto de factura de Xtract
 * @param {string} imacId - ID de la factura en IMAC
 */
function logDiscrepancyAfterSend(invoice, imacId) {
    const totalAmount = parseFloat(invoice.total_amount || 0);
    const subtotalSinIva = parseFloat(invoice.extras?.subtotal_sin_iva || 0);
    
    // Separar impuestos internos de otros impuestos
    let sumaImpuestosInternos = 0;
    let sumaImpuestosExternos = 0;
    
    if (invoice.taxes && Array.isArray(invoice.taxes)) {
        invoice.taxes.forEach(tax => {
            const amount = parseFloat(tax.amount || 0);
            if (tax.key === 'impuestos_internos') {
                sumaImpuestosInternos += amount;
            } else {
                sumaImpuestosExternos += amount;
            }
        });
    }
    
    // Considerar descuentos si están disponibles
    const discountAmount = parseFloat(invoice.extras?.discount_amount || 0);
    
    // Validar consistencia
    // Si discountAmount es negativo (como viene de Xtract), convertirlo a positivo para restar correctamente
    const discountToSubtract = Math.abs(discountAmount);
    const totalCalculado = subtotalSinIva + sumaImpuestosInternos + sumaImpuestosExternos - discountToSubtract;
    const diferencia = Math.abs(totalAmount - totalCalculado);
    const tolerancia = 0.01; // 1 centavo de tolerancia
    
    if (diferencia > tolerancia) {
        const discrepancyData = {
            numeroFactura: invoice.number || invoice.id,
            proveedor: invoice.provider_business_name || 'N/A',
            totalXtract: totalAmount,
            subtotalSinIva: subtotalSinIva,
            sumaImpuestosInternos: sumaImpuestosInternos,
            sumaImpuestosExternos: sumaImpuestosExternos,
            sumaImpuestosTotal: sumaImpuestosInternos + sumaImpuestosExternos,
            discountAmount: discountAmount,
            totalCalculado: totalCalculado,
            diferencia: diferencia,
            tolerancia: tolerancia,
            ajusteAplicado: totalAmount > (sumaImpuestosInternos + sumaImpuestosExternos) ? 'subtotal' : 'total',
            enviadoAImac: true
        };
        
        logDiscrepancy(invoice.id, imacId, discrepancyData);
    }
}

module.exports = {
    extractTransformAndSend,
    mapInvoices,
    mapContrapartidas,
    mapImpuestos,
    formatDateForImac,
    formatCuitWithDashes,
    buscarProveedorEnImac,
    mapTipoComprobante,
    mapSignoComprobante,
    mapReferenciaProveedor,
    calculateConsistentAmounts,
    updateXtractInvoiceWithError,
    updateXtractInvoiceWithSuccess,
    logDiscrepancyAfterSend
};
