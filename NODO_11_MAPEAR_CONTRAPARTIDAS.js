// ============================================================================
// NODO 11: MAPEAR CONTRAPARTIDAS
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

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
 * Obtiene cotización (tipo de cambio)
 */
function getExchangeRate(invoice) {
    const currency = invoice.currency?.toUpperCase();
    if (currency === 'ARS') return 1;
    const tipoDeCambio = parseFloat(invoice.extras?.tipo_de_cambio || 1);
    return tipoDeCambio > 0 ? tipoDeCambio : 1;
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

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// Nota: mapContrapartidas usa directamente los datos de invoice.products[].imputations
// que vienen desde Xtract, no necesita consultar datatable adicional
// Los datos de imputations deben venir desde Xtract con:
// - cost_center: cuenta contable
// - auxiliar1: maestro
// - auxiliar7: instancia (opcional, por defecto "3")

// Mapear contrapartidas
const contrapartidasResult = mapContrapartidas(invoice);

// Si hay error en el mapeo, marcar para saltar el procesamiento
if (!contrapartidasResult.success) {
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'contrapartidas_error',
            __errorMessage: contrapartidasResult.error
        }
    };
}

// Si se mapearon correctamente, continuar con el procesamiento
return {
    json: {
        ...invoice,
        __contrapartidas: contrapartidasResult.contrapartidas
    }
};








