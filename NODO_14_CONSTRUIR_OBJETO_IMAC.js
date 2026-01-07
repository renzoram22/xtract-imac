// ============================================================================
// NODO 14: CONSTRUIR OBJETO IMAC
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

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
 * H = Nota de débito, factura
 * D = Nota de crédito
 */
function mapSignoComprobante(type) {
    const typeLower = type?.toLowerCase();
    // Nota de crédito → D
    if (typeLower === 'credit_note' || typeLower === 'nota_de_credito' || typeLower === 'nc') {
        return 'D';
    }
    // Para factura y nota de débito (y cualquier otro tipo) → H
    return 'H';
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
 * Obtiene cotización (tipo de cambio)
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

/**
 * Construye el objeto completo para IMAC
 * Retorna: Objeto IMAC listo para enviar
 */
function construirObjetoImac(invoice, amountValidation, proveedorId, divisionFinal, contrapartidasResult, taxMappingResult, proveedorEventual) {
    // Validar que amountValidation existe
    if (!amountValidation) {
        throw new Error('amountValidation es requerido para construir el objeto IMAC');
    }
    
    const currency = invoice.currency?.toUpperCase();
    const isDollarInvoice = currency === 'USD';
    const cotizacion = getExchangeRate(invoice);
    
    const objetoImac = {
        habilitado: "0",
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
        importeSinImpuestosOrigen: amountValidation.importeSinImpuestosOrigen || "0.00",
        importeSinImpuestosLocal: amountValidation.importeSinImpuestosLocal || "0.00",
        importeTotalOrigen: amountValidation.importeTotalOrigen || "0.00",
        importeTotalLocal: amountValidation.importeTotalLocal || "0.00",
        impresoFiscal: 0,
        numeroCAI: (invoice.electronic_authorization_id && invoice.extras?.electronic_authorization_id_expiration_date)
            ? invoice.electronic_authorization_id
            : null,
        fechaVencimientoCAI: (invoice.electronic_authorization_id && invoice.extras?.electronic_authorization_id_expiration_date)
            ? formatDateForImac(invoice.extras.electronic_authorization_id_expiration_date)
            : null,
        contrapartidas: contrapartidasResult?.contrapartidas || [],
        impuestos: taxMappingResult?.impuestos || []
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
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// ⚠️ VALIDACIÓN CRÍTICA: Verificar que es una factura válida, no un objeto de DataTable o error
// Si tiene campos de DataTable de impuestos, es un objeto incorrecto
if (invoice.key_xtract || invoice.IMPE_IMPUESTO || invoice.CIMP_CATEGORIA_IMP) {
    console.error('❌ ERROR: El nodo 14 está recibiendo un objeto del DataTable de impuestos en lugar de una factura.');
    console.error('   Objeto recibido:', JSON.stringify(invoice, null, 2));
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'invalid_input_type',
            __errorMessage: 'El nodo 14 recibió un objeto del DataTable de impuestos en lugar de una factura. Verificar las conexiones del workflow.'
        }
    };
}

// Validar que es una factura (debe tener campos básicos de factura)
if (!invoice.id && !invoice.number) {
    console.error('❌ ERROR: El objeto recibido no parece ser una factura válida.');
    console.error('   Objeto recibido:', JSON.stringify(invoice, null, 2));
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'invalid_invoice',
            __errorMessage: 'El objeto recibido no es una factura válida. Debe tener al menos "id" o "number".'
        }
    };
}

// Validar que existan los datos necesarios antes de construir el objeto IMAC
if (!invoice.__amountValidation) {
    console.error('❌ ERROR: No se encontró validación de importes.');
    console.error('   Factura ID:', invoice.id || invoice.number);
    console.error('   Campos disponibles:', Object.keys(invoice).join(', '));
    
    // Diagnosticar qué falta para la validación de importes
    let diagnosticMessage = 'No se encontró validación de importes (__amountValidation). ';
    
    // Verificar campos básicos necesarios para calcular importes
    if (!invoice.total_amount && (!invoice.products || invoice.products.length === 0)) {
        diagnosticMessage += 'Falta total_amount y no hay productos para calcular importes. ';
    } else {
        if (invoice.total_amount) {
            diagnosticMessage += `total_amount presente: ${invoice.total_amount}. `;
        }
        if (invoice.products && invoice.products.length > 0) {
            diagnosticMessage += `Productos presentes: ${invoice.products.length}. `;
        }
    }
    
    if (!invoice.currency) {
        diagnosticMessage += 'Falta currency. ';
    } else {
        diagnosticMessage += `Currency: ${invoice.currency}. `;
    }
    
    if (invoice.currency?.toUpperCase() === 'USD' && !invoice.extras?.tipo_de_cambio) {
        diagnosticMessage += 'Factura en USD pero falta tipo_de_cambio en extras. ';
    }
    
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_amount_validation',
            __errorMessage: diagnosticMessage
        }
    };
}

if (!invoice.__proveedorId) {
    // Verificar si hay un error previo del nodo de búsqueda de proveedor
    if (invoice.__errorMessage && invoice.__errorType === 'provider_not_found') {
        return {
            json: {
                ...invoice,
                __skipProcessing: true,
                __status: 'error',
                __errorType: 'missing_provider_id',
                __errorMessage: invoice.__errorMessage
            }
        };
    }
    
    // Si no hay error previo, diagnosticar qué falta
    let diagnosticMessage = 'No se encontró ID de proveedor (__proveedorId). ';
    
    // Verificar si hay datos del proveedor en la factura
    if (!invoice.provider_tax_id && !invoice.provider_cuit) {
        diagnosticMessage += 'Falta CUIT del proveedor (provider_tax_id o provider_cuit) en la factura. ';
    } else {
        const cuit = invoice.provider_tax_id || invoice.provider_cuit;
        diagnosticMessage += `CUIT del proveedor presente: ${cuit}. `;
        
        // Verificar si es proveedor eventual
        if (invoice.__proveedorEventual) {
            diagnosticMessage += 'Es proveedor eventual pero no se asignó __proveedorId. ';
        } else {
            diagnosticMessage += 'No es proveedor eventual. Verificar si el CUIT existe en IMAC. ';
        }
    }
    
    if (!invoice.provider_business_name) {
        diagnosticMessage += 'Falta nombre del proveedor (provider_business_name). ';
    }
    
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_provider_id',
            __errorMessage: diagnosticMessage
        }
    };
}

if (!invoice.__division) {
    // Verificar si hay un error previo del nodo de división
    if (invoice.__errorMessage && (invoice.__errorType === 'division_not_found' || invoice.__errorType === 'missing_client_tax_id')) {
        return {
            json: {
                ...invoice,
                __skipProcessing: true,
                __status: 'error',
                __errorType: 'missing_division',
                __errorMessage: invoice.__errorMessage
            }
        };
    }
    
    // Si no hay error previo, diagnosticar qué falta
    let diagnosticMessage = 'No se encontró división. ';
    
    // Verificar si falta CUIT del cliente
    if (!invoice.client_tax_id) {
        diagnosticMessage += 'Falta CUIT del cliente (client_tax_id) en la factura. ';
    } else {
        diagnosticMessage += `CUIT del cliente presente: ${invoice.client_tax_id}. `;
    }
    
    // Verificar si hay style
    const styleDivisionRaw = invoice.extras?.style;
    if (styleDivisionRaw === undefined || styleDivisionRaw === null || String(styleDivisionRaw).trim() === '') {
        diagnosticMessage += 'No hay style en extras.style. ';
    } else {
        const styleStr = String(styleDivisionRaw).trim();
        const isNumeric = /^\d+$/.test(styleStr);
        if (!isNumeric) {
            diagnosticMessage += `Style presente pero no es numérico: "${styleStr}". `;
        } else {
            const styleNum = Number(styleStr);
            if (styleNum < 0 || styleNum > 32767) {
                diagnosticMessage += `Style fuera de rango válido (0-32767): ${styleNum}. `;
            } else {
                diagnosticMessage += `Style válido presente: ${styleNum}, pero no se asignó división. `;
            }
        }
    }
    
    // Verificar si el CUIT está en la tabla de divisiones
    if (invoice.client_tax_id) {
        const normalizedCuit = String(invoice.client_tax_id).replace(/[-\s]/g, '');
        diagnosticMessage += `CUIT normalizado: ${normalizedCuit}. Verificar si este CUIT está en la tabla de divisiones por CUIT.`;
    }
    
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_division',
            __errorMessage: diagnosticMessage
        }
    };
}

if (!invoice.__contrapartidas || !Array.isArray(invoice.__contrapartidas) || invoice.__contrapartidas.length === 0) {
    // Verificar si hay un error previo de contrapartidas
    if (invoice.__errorMessage && invoice.__errorType === 'contrapartidas_error') {
        return {
            json: {
                ...invoice,
                __skipProcessing: true,
                __status: 'error',
                __errorType: 'missing_contrapartidas',
                __errorMessage: invoice.__errorMessage
            }
        };
    }
    
    // Si no hay error previo, diagnosticar qué falta
    let diagnosticMessage = 'No se encontraron contrapartidas. ';
    
    if (!invoice.products || !Array.isArray(invoice.products) || invoice.products.length === 0) {
        diagnosticMessage += 'La factura no tiene productos.';
    } else {
        // Verificar qué productos faltan campos de imputations
        const productosSinImputations = [];
        const productosSinCostCenter = [];
        const productosSinAuxiliar1 = [];
        
        invoice.products.forEach((product, index) => {
            const imputations = product.imputations || {};
            
            if (!imputations || Object.keys(imputations).length === 0) {
                productosSinImputations.push({
                    index: index + 1,
                    id: product.id || 'N/A',
                    description: product.description || 'Sin descripción'
                });
            } else {
                if (!imputations.cost_center) {
                    productosSinCostCenter.push({
                        index: index + 1,
                        id: product.id || 'N/A',
                        description: product.description || 'Sin descripción'
                    });
                }
                if (!imputations.auxiliar1) {
                    productosSinAuxiliar1.push({
                        index: index + 1,
                        id: product.id || 'N/A',
                        description: product.description || 'Sin descripción'
                    });
                }
            }
        });
        
        if (productosSinImputations.length > 0) {
            diagnosticMessage += `Productos sin imputations: ${productosSinImputations.map(p => `#${p.index} (ID: ${p.id})`).join(', ')}. `;
        }
        if (productosSinCostCenter.length > 0) {
            diagnosticMessage += `Productos sin cost_center: ${productosSinCostCenter.map(p => `#${p.index} (ID: ${p.id})`).join(', ')}. `;
        }
        if (productosSinAuxiliar1.length > 0) {
            diagnosticMessage += `Productos sin auxiliar1 (maestro): ${productosSinAuxiliar1.map(p => `#${p.index} (ID: ${p.id})`).join(', ')}. `;
        }
        
        if (productosSinImputations.length === 0 && productosSinCostCenter.length === 0 && productosSinAuxiliar1.length === 0) {
            diagnosticMessage += 'Todos los productos tienen imputations completos, pero no se generaron contrapartidas.';
        }
    }
    
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_contrapartidas',
            __errorMessage: diagnosticMessage
        }
    };
}

if (!invoice.__impuestos) {
    // Verificar si hay un error previo del nodo de mapeo de impuestos
    if (invoice.__errorMessage && invoice.__errorType === 'impuestos_error') {
        return {
            json: {
                ...invoice,
                __skipProcessing: true,
                __status: 'error',
                __errorType: 'missing_impuestos',
                __errorMessage: invoice.__errorMessage
            }
        };
    }
    
    // Si no hay error previo, diagnosticar qué falta
    let diagnosticMessage = 'No se encontraron impuestos mapeados (__impuestos). ';
    
    // Verificar si hay impuestos en la factura original
    if (!invoice.taxes || !Array.isArray(invoice.taxes) || invoice.taxes.length === 0) {
        diagnosticMessage += 'La factura no tiene impuestos (taxes) en Xtract. Esto es válido si la factura realmente no tiene impuestos. ';
    } else {
        diagnosticMessage += `La factura tiene ${invoice.taxes.length} impuesto(s) en Xtract: `;
        const taxKeys = invoice.taxes.map(t => t.key || 'N/A').join(', ');
        diagnosticMessage += `${taxKeys}. `;
        
        // Verificar si hay impuestos no mapeados
        if (invoice.__impuestosNoMapeados && invoice.__impuestosNoMapeados.length > 0) {
            diagnosticMessage += `Hay ${invoice.__impuestosNoMapeados.length} impuesto(s) no mapeados: `;
            const unmappedKeys = invoice.__impuestosNoMapeados.map(t => t.key || 'N/A').join(', ');
            diagnosticMessage += `${unmappedKeys}. Verificar que estos impuestos estén en el mapeo de impuestos. `;
        }
    }
    
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_impuestos',
            __errorMessage: diagnosticMessage
        }
    };
}

// Log de diagnóstico antes de construir
console.log('='.repeat(80));
console.log('🔍 DIAGNÓSTICO - Antes de construir objeto IMAC:');
console.log('='.repeat(80));
console.log('📋 Factura ID:', invoice.id || invoice.number || 'N/A');
console.log('✅ __amountValidation:', invoice.__amountValidation ? 'Presente' : 'FALTANTE');
console.log('✅ __proveedorId:', invoice.__proveedorId || 'FALTANTE');
console.log('✅ __division:', invoice.__division || 'FALTANTE');
console.log('✅ __contrapartidas:', invoice.__contrapartidas ? `${invoice.__contrapartidas.length} items` : 'FALTANTE');
console.log('✅ __impuestos:', invoice.__impuestos ? `${invoice.__impuestos.length} items` : 'FALTANTE');
console.log('✅ __proveedorEventual:', invoice.__proveedorEventual ? 'Presente' : 'No');
console.log('📊 Campos disponibles:', Object.keys(invoice).filter(k => !k.startsWith('__')).join(', '));
console.log('='.repeat(80));

// Construir el objeto IMAC usando todas las validaciones y mapeos anteriores
const objetoImac = construirObjetoImac(
    invoice,
    invoice.__amountValidation,
    invoice.__proveedorId,
    invoice.__division,
    { contrapartidas: invoice.__contrapartidas },
    { impuestos: invoice.__impuestos || [] },
    invoice.__proveedorEventual
);

// Guardar metadata para después (necesario para subir adjunto y habilitar comprobante)
objetoImac.__xtractId = invoice.id;
objetoImac.__xtractNumber = invoice.number || invoice.id;
objetoImac.__documentUrl = invoice.document_url || null;

// Mostrar log del objeto IMAC en la consola de n8n
console.log('='.repeat(80));
console.log('📋 OBJETO IMAC CONSTRUIDO:');
console.log('='.repeat(80));
console.log(JSON.stringify(objetoImac, null, 2));
console.log('='.repeat(80));
console.log('📊 Resumen:');
console.log(`   - Factura Xtract ID: ${objetoImac.__xtractId}`);
console.log(`   - Número: ${objetoImac.__xtractNumber}`);
console.log(`   - División: ${objetoImac.division}`);
console.log(`   - Tipo: ${objetoImac.tipo}`);
console.log(`   - Proveedor: ${objetoImac.proveedor}`);
console.log(`   - Moneda: ${objetoImac.moneda}`);
console.log(`   - Total Origen: ${objetoImac.importeTotalOrigen}`);
console.log(`   - Total Local: ${objetoImac.importeTotalLocal}`);
console.log(`   - Contrapartidas: ${objetoImac.contrapartidas.length}`);
console.log(`   - Impuestos: ${objetoImac.impuestos.length}`);
console.log(`   - Document URL: ${objetoImac.__documentUrl ? 'Sí' : 'No'}`);
console.log('='.repeat(80));

return {
    json: objetoImac
};

