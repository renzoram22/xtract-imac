/**
 * Funciones para usar en nodos Code de n8n
 * Copiar y pegar estas funciones en los nodos Code según corresponda
 */

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

/**
 * Formatea un CUIT agregando guiones: XX-XXXXXXXX-X
 */
function formatearCuitConGuiones(cuit) {
    if (!cuit) return '';
    const cuitLimpio = cuit.toString().trim().replace(/[-\s]/g, '');
    if (cuitLimpio.length !== 11) return cuit;
    return `${cuitLimpio.substring(0, 2)}-${cuitLimpio.substring(2, 10)}-${cuitLimpio.substring(10)}`;
}

/**
 * Remueve guiones y espacios de un CUIT
 */
function limpiarCuitSinGuiones(cuit) {
    if (!cuit) return '';
    return cuit.toString().replace(/[-\s]/g, '');
}

/**
 * Formatea fecha para IMAC (YYYYMMDD)
 */
function formatDateForImac(dateString) {
    if (!dateString || dateString === 'null' || dateString === 'undefined') return "";
    
    try {
        // Formato DD/MM/YYYY
        if (dateString.includes('/')) {
            const parts = dateString.split('/');
            if (parts.length !== 3) return "";
            const [day, month, year] = parts;
            let correctedYear = year;
            if (year.length === 2) {
                correctedYear = `20${year}`;
            }
            return `${correctedYear}${month.padStart(2, '0')}${day.padStart(2, '0')}`;
        }
        
        // Formato ISO (YYYY-MM-DD)
        if (dateString.includes('-') && !dateString.includes('T')) {
            const parts = dateString.split('-');
            if (parts.length !== 3) return "";
            const [year, month, day] = parts;
            return `${year}${month.padStart(2, '0')}${day.padStart(2, '0')}`;
        }
        
        // Formato ISO con tiempo
        if (dateString.includes('T')) {
            const date = new Date(dateString);
            if (isNaN(date.getTime())) return "";
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}${month}${day}`;
        }
        
        // Intentar parsear como fecha
        const date = new Date(dateString);
        if (!isNaN(date.getTime())) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}${month}${day}`;
        }
        
        return "";
    } catch (error) {
        return "";
    }
}

/**
 * Parsea fecha de Xtract a objeto Date
 */
function parseXtractDateToDate(dateInput) {
    if (!dateInput) return null;
    try {
        if (typeof dateInput === 'string') {
            if (dateInput.includes('/')) {
                const [d, m, y] = dateInput.split('/');
                return new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
            }
            if (dateInput.includes('T')) {
                return new Date(dateInput);
            }
            if (dateInput.includes('-')) {
                return new Date(dateInput);
            }
        }
        const d = new Date(dateInput);
        return isNaN(d.getTime()) ? null : d;
    } catch {
        return null;
    }
}

/**
 * Calcula fecha contable según reglas
 */
function computeFechaContable(dateStr, createdAtStr) {
    const provDate = parseXtractDateToDate(dateStr);
    const recvDate = parseXtractDateToDate(createdAtStr);

    if (!provDate && !recvDate) {
        return formatDateForImac(dateStr || createdAtStr || "");
    }
    if (!provDate) {
        return formatDateForImac(recvDate.toISOString());
    }
    if (!recvDate) {
        return formatDateForImac(provDate.toISOString());
    }

    const prov = new Date(provDate.getFullYear(), provDate.getMonth(), provDate.getDate());
    const recv = new Date(recvDate.getFullYear(), recvDate.getMonth(), recvDate.getDate());

    if (recv < prov) {
        return formatDateForImac(prov.toISOString());
    }

    let candidate = recv;
    const sameMonthAndYear = (prov.getFullYear() === recv.getFullYear()) && (prov.getMonth() === recv.getMonth());
    
    if (sameMonthAndYear) {
        candidate = prov;
    } else {
        const isNextMonthSameYear = (recv.getFullYear() === prov.getFullYear()) && (recv.getMonth() === prov.getMonth() + 1);
        const isNextMonthCrossYear = (prov.getMonth() === 11) && (recv.getMonth() === 0) && (recv.getFullYear() === prov.getFullYear() + 1);

        if (isNextMonthSameYear || isNextMonthCrossYear) {
            const recvDay = recv.getDate();
            candidate = recvDay <= 10 ? prov : recv;
        }
    }

    if (candidate < prov) candidate = prov;
    if (candidate > recv) candidate = recv;

    return formatDateForImac(candidate.toISOString());
}

/**
 * Calcula fecha de recepción (no puede ser anterior a fecha del comprobante)
 */
function computeFechaRecepcionClamped(dateStr, createdAtStr) {
    const provDate = parseXtractDateToDate(dateStr);
    const recvDate = parseXtractDateToDate(createdAtStr);

    if (!provDate && !recvDate) {
        return formatDateForImac(dateStr || createdAtStr || "");
    }
    if (!provDate) {
        return formatDateForImac(recvDate.toISOString());
    }
    if (!recvDate) {
        return formatDateForImac(provDate.toISOString());
    }

    const prov = new Date(provDate.getFullYear(), provDate.getMonth(), provDate.getDate());
    const recv = new Date(recvDate.getFullYear(), recvDate.getMonth(), recvDate.getDate());

    const maxDate = recv > prov ? recv : prov;
    return formatDateForImac(maxDate.toISOString());
}

/**
 * Mapea tipo de comprobante
 */
function mapTipoComprobante(type) {
    const typeMap = {
        'invoice': 'FC',
        'credit_note': 'NC',
        'debit_note': 'ND',
        'receipt': 'RC'
    };
    return typeMap[type?.toLowerCase()] || 'FC';
}

/**
 * Mapea signo del comprobante
 */
function mapSignoComprobante(type) {
    const typeLower = type?.toLowerCase();
    if (typeLower === 'credit_note') return '-1';
    if (typeLower === 'debit_note') return '1';
    return '1';
}

/**
 * Mapea moneda
 */
function mapCurrency(currency) {
    const currencyMap = {
        'USD': 'DL',
        'ARS': 'PS',
        'EUR': 'EU',
        'BRL': 'BR'
    };
    return currencyMap[currency?.toUpperCase()] || 'PS';
}

/**
 * Obtiene cotización
 */
function getExchangeRate(invoice) {
    const currency = invoice.currency?.toUpperCase();
    if (currency === 'ARS') return 1;
    const tipoDeCambio = parseFloat(invoice.extras?.tipo_de_cambio || 1);
    return tipoDeCambio > 0 ? tipoDeCambio : 1;
}

/**
 * Mapea referencia del proveedor
 * Formato para FCP: Letra + 4 dígitos punto de venta + 8 dígitos número
 * El punto de venta se limita a exactamente 4 dígitos (últimos 4 si tiene más, relleno con ceros si tiene menos)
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
    
    return referencia.substring(0, 50);
}

// ============================================================================
// FUNCIONES DE VALIDACIÓN Y MAPEO
// ============================================================================

/**
 * Valida importes consistentes
 * Retorna: { hasDiscrepancy: boolean, errorMessage: string, importeSinImpuestosOrigen, ... }
 */
function calculateConsistentAmounts(invoice) {
    const totalAmount = parseFloat(invoice.total_amount || 0);
    
    let subtotalSinIva = 0;
    if (invoice.products && Array.isArray(invoice.products) && invoice.products.length > 0) {
        subtotalSinIva = invoice.products.reduce((sum, product) => {
            return sum + parseFloat(product.amount || 0);
        }, 0);
    } else {
        subtotalSinIva = parseFloat(invoice.extras?.subtotal_sin_iva || 0);
    }
    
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
    
    const discountAmount = parseFloat(invoice.extras?.discount_amount || 0);
    const discountToSubtract = Math.abs(discountAmount);
    const totalCalculado = subtotalSinIva + sumaImpuestosInternos + sumaImpuestosExternos - discountToSubtract;
    const diferencia = Math.abs(totalAmount - totalCalculado);
    const tolerancia = 0.01;
    
    if (diferencia > tolerancia) {
        return {
            hasDiscrepancy: true,
            errorMessage: `Discrepancia en importes: Total=${totalAmount}, Calculado=${totalCalculado}, Diferencia=${diferencia}`,
            importeSinImpuestosOrigen: subtotalSinIva,
            importeSinImpuestosLocal: subtotalSinIva,
            importeTotalOrigen: totalAmount,
            importeTotalLocal: totalAmount
        };
    }
    
    const currency = invoice.currency?.toUpperCase();
    const isDollarInvoice = currency === 'USD';
    const cotizacion = getExchangeRate(invoice);
    
    let importeSinImpuestosOrigen = subtotalSinIva;
    let importeSinImpuestosLocal = subtotalSinIva;
    let importeTotalOrigen = totalAmount;
    let importeTotalLocal = totalAmount;
    
    if (isDollarInvoice) {
        importeSinImpuestosLocal = subtotalSinIva * cotizacion;
        importeTotalLocal = totalAmount * cotizacion;
    }
    
    return {
        hasDiscrepancy: false,
        errorMessage: null,
        importeSinImpuestosOrigen: importeSinImpuestosOrigen.toFixed(2),
        importeSinImpuestosLocal: importeSinImpuestosLocal.toFixed(2),
        importeTotalOrigen: importeTotalOrigen.toFixed(2),
        importeTotalLocal: importeTotalLocal.toFixed(2)
    };
}

/**
 * Verifica si es proveedor eventual
 * Retorna: { nombre, cuit, cuitSinGuiones } o null
 * 
 * NOTA: En n8n, cargar proveedores_eventuales.json como variable de entorno
 * o base de datos y pasarla como parámetro
 */
function esProveedorEventual(providerTaxId, proveedoresEventuales) {
    if (!providerTaxId || !proveedoresEventuales) return null;
    
    const cuitFormateado = formatearCuitConGuiones(providerTaxId);
    
    for (const eventual of proveedoresEventuales) {
        if (eventual.CUIT && eventual.CUIT.trim() !== '') {
            const eventualCuitFormateado = eventual.CUIT.trim();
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
 * Mapea división del cliente
 * Retorna: { success: boolean, division: string, error: string }
 * 
 * NOTA: En n8n, cargar division_por_cuit.json como variable de entorno
 */
function mapClientToDivision(clientTaxId, styleDivisionRaw, divisionPorCuit) {
    if (!clientTaxId) {
        return { 
            success: false, 
            division: null, 
            error: 'CUIT del cliente no proporcionado' 
        };
    }
    
    // Primero verificar si hay style válido
    if (styleDivisionRaw !== undefined && styleDivisionRaw !== null && String(styleDivisionRaw).trim() !== '') {
        const styleStr = String(styleDivisionRaw).trim();
        const isNumeric = /^\d+$/.test(styleStr);
        const styleNum = isNumeric ? Number(styleStr) : NaN;
        const isSmallintRange = isNumeric && styleNum >= 0 && styleNum <= 32767;
        
        if (isSmallintRange) {
            return { success: true, division: String(styleNum) };
        }
    }
    
    // Si no hay style válido, buscar en mapeo por CUIT
    const normalizedCuit = clientTaxId.replace(/[-\s]/g, '');
    
    if (divisionPorCuit && Array.isArray(divisionPorCuit)) {
        for (const registro of divisionPorCuit) {
            if (registro.CUIT && registro.CUIT !== '-') {
                const normalizedRegistroCuit = registro.CUIT.replace(/[-\s]/g, '');
                if (normalizedCuit === normalizedRegistroCuit) {
                    const division = registro.División?.toString();
                    return { success: true, division: division };
                }
            }
        }
    }
    
    return { 
        success: false, 
        division: null, 
        error: `CUIT cliente ${clientTaxId} no encontrado en tabla de divisiones` 
    };
}

/**
 * Busca maestro e instancia por CUIT del proveedor
 * Retorna: { maestro: string, instancia: string, cuentaContable: string }
 * 
 * NOTA: En n8n, cargar mapeo_proveedores_imputaciones.json como variable de entorno
 */
function buscarMaestroEInstancia(cuitProveedor, mapeoProveedoresImputaciones) {
    if (!cuitProveedor) {
        return { maestro: 'CCO', instancia: '3', cuentaContable: undefined };
    }
    
    const normalizedCuit = cuitProveedor.replace(/[-\s]/g, '');
    const proveedorData = mapeoProveedoresImputaciones[normalizedCuit];
    
    if (proveedorData) {
        return {
            maestro: proveedorData.maestro || 'CCO',
            instancia: proveedorData.instancia || '3',
            cuentaContable: proveedorData.cuentaContable
        };
    }
    
    return { maestro: 'CCO', instancia: '3', cuentaContable: undefined };
}

/**
 * Mapea contrapartidas desde productos
 * Ahora usa directamente los datos de product.imputations de Xtract:
 * - cost_center → cuentaContable
 * - auxiliar7 → instancia
 * - auxiliar1 → maestro
 * Retorna: { success: boolean, contrapartidas: Array, error: string }
 */
function mapContrapartidas(invoice) {
    // Determinar si es factura en dólares y obtener tipo de cambio
    const currency = invoice.currency?.toUpperCase();
    const isDollarInvoice = currency === 'USD';
    const tipoDeCambio = isDollarInvoice ? parseFloat(invoice.extras?.tipo_de_cambio || 1000) : 1;
    
    if (!invoice.products || !Array.isArray(invoice.products) || invoice.products.length === 0) {
        // Fallback si no hay products - usar cuenta por defecto
        const signoGeneral = mapSignoComprobante(invoice.extras?.type);
        const signoContrapartida = signoGeneral === "H" ? "D" : "H";
        
        const subtotalOrigen = parseFloat(invoice.extras?.subtotal_sin_iva || invoice.total_amount || 0);
        const subtotalPesos = isDollarInvoice ? subtotalOrigen * tipoDeCambio : subtotalOrigen;
        
        return {
            success: true,
            contrapartidas: [{
                cuentaContable: "53310",
                signo: signoContrapartida,
                importeLocal: subtotalPesos.toFixed(2),
                importeOrigen: (isDollarInvoice ? subtotalOrigen : subtotalPesos).toFixed(2),
                descripcion: invoice.provider_business_name || 'Proveedor',
                maestro: "CCO", // Valor por defecto
                instancia: "3" // Valor por defecto
            }]
        };
    }
    
    const signoGeneral = mapSignoComprobante(invoice.extras?.type);
    const signoContrapartida = signoGeneral === "H" ? "D" : "H";
    
    const contrapartidas = [];
    
    for (const product of invoice.products) {
        // Obtener valores de imputations desde Xtract (ahora son obligatorios)
        const imputations = product.imputations || {};

        // Validar que el producto tenga los campos requeridos de imputations
        if (!imputations.cost_center) {
            return {
                success: false,
                contrapartidas: [],
                error: `Producto ${product.id || 'N/A'} (factura ${invoice.number || invoice.id}) no tiene cost_center en imputations. Factura NO enviada a IMAC.`
            };
        }
        
        if (!imputations.auxiliar1) {
            return {
                success: false,
                contrapartidas: [],
                error: `Producto ${product.id || 'N/A'} (factura ${invoice.number || invoice.id}) no tiene auxiliar1 (maestro) en imputations. Factura NO enviada a IMAC.`
            };
        }
        
        // auxiliar7 es opcional, si no existe se usa un valor por defecto
        const instanciaFinal = imputations.auxiliar7 || "3";
        
        const amountOrigen = parseFloat(product.amount || 0);
        const importeLocalPesos = isDollarInvoice ? amountOrigen * tipoDeCambio : amountOrigen;
        
        if (importeLocalPesos === 0 || amountOrigen === 0) {
            continue;
        }
        
        contrapartidas.push({
            cuentaContable: imputations.cost_center, // Usar cost_center de Xtract
            signo: signoContrapartida,
            importeLocal: importeLocalPesos.toFixed(2),
            importeOrigen: (isDollarInvoice ? amountOrigen : importeLocalPesos).toFixed(2),
            descripcion: (product.description || "").substring(0, 30),
            maestro: imputations.auxiliar1, // Usar auxiliar1 de Xtract como maestro
            instancia: instanciaFinal // Usar auxiliar7 de Xtract (o valor por defecto)
        });
    }
    
    // Filtrar contrapartidas con importe 0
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
 * Mapea impuestos de Xtract a formato IMAC
 * Retorna: { impuestos: Array, impuestosNoMapeados: Array }
 * 
 * NOTA: En n8n, cargar mapeo_xtract_impuestos.json como variable de entorno
 */
function mapImpuestos(invoice, taxMapping) {
    const impuestos = [];
    const impuestosNoMapeados = [];

    if (!invoice.taxes || !Array.isArray(invoice.taxes)) {
        return { impuestos, impuestosNoMapeados };
    }

    let subtotalSinIva = parseFloat(invoice.extras?.subtotal_sin_iva || 0);
    
    if (subtotalSinIva === 0 && invoice.products && Array.isArray(invoice.products)) {
        subtotalSinIva = invoice.products.reduce((sum, product) => {
            return sum + parseFloat(product.amount || 0);
        }, 0);
    }

    invoice.taxes.forEach(tax => {
        // Ignorar impuestos internos
        if (tax.key === 'impuestos_internos') {
            return;
        }
        
        const impuestoAmount = parseFloat(tax.amount || 0);
        
        let tasa = 0;
        if (subtotalSinIva > 0 && impuestoAmount > 0) {
            tasa = Math.round((impuestoAmount / subtotalSinIva) * 10000) / 100;
        }

        const taxMappingData = taxMapping[tax.key];
        
        if (taxMappingData) {
            const currency = invoice.currency?.toUpperCase();
            const isDollarInvoice = currency === 'USD';
            const tipoDeCambio = isDollarInvoice ? parseFloat(invoice.extras?.tipo_de_cambio || 1000) : 1;
            
            const importeGravadoLocal = subtotalSinIva * tipoDeCambio;
            const impuestoLocal = impuestoAmount * tipoDeCambio;
            
            impuestos.push({
                impuesto: taxMappingData.IMPE_IMPUESTO,
                categoria: taxMappingData.CIMP_CATEGORIA_IMP,
                importeGravadoOrigen: subtotalSinIva.toFixed(2),
                importeGravadoLocal: importeGravadoLocal.toFixed(2),
                impuestoOrigen: impuestoAmount.toFixed(2),
                impuestoLocal: impuestoLocal.toFixed(2),
                factor: 1,
                tasa: tasa
            });
        } else {
            impuestosNoMapeados.push({
                key: tax.key,
                amount: impuestoAmount,
                tasa: tasa
            });
        }
    });

    return { impuestos, impuestosNoMapeados };
}

/**
 * Construye el objeto completo para IMAC
 * Retorna: Objeto IMAC listo para enviar
 */
function construirObjetoImac(invoice, amountValidation, proveedorId, divisionFinal, contrapartidasResult, taxMappingResult, proveedorEventual) {
    const currency = invoice.currency?.toUpperCase();
    const isDollarInvoice = currency === 'USD';
    const cotizacion = getExchangeRate(invoice);
    
    const objetoImac = {
        habilitado: "1",
        division: divisionFinal,
        tipo: mapTipoComprobante(invoice.extras?.type),
        proveedor: proveedorId,
        moneda: mapCurrency(invoice.currency),
        condicionDePago: "15",
        descripcion: `https://platform.xtract.app/invoices/${invoice.id}`,
        signo: mapSignoComprobante(invoice.extras?.type),
        cotizacion: cotizacion,
        referenciaProveedor: mapReferenciaProveedor(invoice),
        fecha: computeFechaContable(invoice.date, invoice.created_at),
        fechaProveedor: formatDateForImac(invoice.date),
        fechaRecepcion: computeFechaRecepcionClamped(invoice.date, invoice.created_at),
        fechaDeAlta: formatDateForImac(invoice.date),
        calculaImportesMonedaLocal: "0",
        origen: "1",
        importeSinImpuestosOrigen: amountValidation.importeSinImpuestosOrigen,
        importeSinImpuestosLocal: amountValidation.importeSinImpuestosLocal,
        importeTotalOrigen: amountValidation.importeTotalOrigen,
        importeTotalLocal: amountValidation.importeTotalLocal,
        impresoFiscal: 0,
        numeroCAI: (invoice.electronic_authorization_id && invoice.extras?.electronic_authorization_id_expiration_date)
            ? invoice.electronic_authorization_id
            : null,
        fechaVencimientoCAI: (invoice.electronic_authorization_id && invoice.extras?.electronic_authorization_id_expiration_date)
            ? formatDateForImac(invoice.extras.electronic_authorization_id_expiration_date)
            : null,
        contrapartidas: contrapartidasResult.contrapartidas,
        impuestos: taxMappingResult.impuestos
    };
    
    // Agregar proveedor eventual si existe
    if (proveedorEventual) {
        objetoImac.proveedorEventual = {
            nombre: proveedorEventual.nombre,
            cuit: proveedorEventual.cuitSinGuiones || limpiarCuitSinGuiones(proveedorEventual.cuit),
            localidad: "CABA",
            condicionIVA: "RI",
            utilizable: 1
        };
    }
    
    return objetoImac;
}

// ============================================================================
// EJEMPLO DE USO EN NODO CODE DE N8N
// ============================================================================

/**
 * EJEMPLO 1: Validar Importes
 * 
 * En un nodo Code de n8n, usar así:
 * 
 * const invoice = $input.item.json;
 * const validation = calculateConsistentAmounts(invoice);
 * 
 * if (validation.hasDiscrepancy) {
 *   return {
 *     json: {
 *       ...invoice,
 *       __validationError: validation.errorMessage,
 *       __skipProcessing: true
 *     }
 *   };
 * }
 * 
 * return {
 *   json: {
 *     ...invoice,
 *     __amountValidation: validation
 *   }
 * };
 */

/**
 * EJEMPLO 2: Verificar Proveedor Eventual
 * 
 * // Cargar datos desde variable de entorno (configurar en n8n)
 * const proveedoresEventuales = JSON.parse($env.PROVEEDORES_EVENTUALES || '[]');
 * const invoice = $input.item.json;
 * 
 * const proveedorEventual = esProveedorEventual(invoice.provider_tax_id, proveedoresEventuales);
 * 
 * return {
 *   json: {
 *     ...invoice,
 *     __proveedorEventual: proveedorEventual,
 *     __proveedorId: proveedorEventual ? "2765" : null
 *   }
 * };
 */

/**
 * EJEMPLO 3: Mapear División
 * 
 * const divisionPorCuit = JSON.parse($env.DIVISION_POR_CUIT || '[]');
 * const invoice = $input.item.json;
 * 
 * const divisionResult = mapClientToDivision(
 *   invoice.client_tax_id,
 *   invoice.extras?.style,
 *   divisionPorCuit
 * );
 * 
 * if (!divisionResult.success) {
 *   return {
 *     json: {
 *       ...invoice,
 *       __error: divisionResult.error,
 *       __skipProcessing: true
 *     }
 *   };
 * }
 * 
 * return {
 *   json: {
 *     ...invoice,
 *     __division: divisionResult.division
 *   }
 * };
 */

