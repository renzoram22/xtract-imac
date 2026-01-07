// ============================================================================
// NODO 4: VALIDAR IMPORTES
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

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
 * Obtiene cotización (tipo de cambio)
 */
function getExchangeRate(invoice) {
    const currency = invoice.currency?.toUpperCase();
    if (currency === 'ARS') return 1;
    const tipoDeCambio = parseFloat(invoice.extras?.tipo_de_cambio || 1);
    return tipoDeCambio > 0 ? tipoDeCambio : 1;
}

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

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
// Si viene del Split Items, puede estar en .data o directamente en el json
const invoice = $input.item.json.data || $input.item.json;

// Validar importes
const validation = calculateConsistentAmounts(invoice);

// Si hay discrepancia, marcar para saltar el procesamiento
if (validation.hasDiscrepancy) {
  return {
    json: {
      ...invoice,
      __validationError: validation.errorMessage,
      __skipProcessing: true,
      __status: 'error',
      __errorType: 'amount_discrepancy'
    }
  };
}

// Si no hay discrepancia, continuar con el procesamiento
return {
  json: {
    ...invoice,
    __amountValidation: validation,
    __skipProcessing: false
  }
};








