const { mapInvoices } = require('./index');
const IMAC = require('./imac-constants');

/**
 * Validar que un invoice esté correctamente mapeado para IMAC
 */
function validateInvoiceForImac(invoice) {
    const errors = [];
    const warnings = [];
    
    // Validar campos requeridos
    const requiredFields = {
        habilitado: 'boolean',
        division: 'number',
        tipo: 'number',
        proveedor: 'string',
        moneda: 'number',
        condicionDePago: 'number',
        descripcion: 'string',
        signo: 'number',
        cotizacion: 'number',
        referenciaProveedor: 'string',
        fecha: 'string',
        fechaProveedor: 'string',
        fechaRecepcion: 'string',
        fechaDeAlta: 'string',
        calculaImportesMonedaLocal: 'boolean',
        origen: 'string',
        importeSinImpuestosOrigen: 'number',
        importeSinImpuestosLocal: 'number',
        importeTotalOrigen: 'number',
        importeTotalLocal: 'number',
        impresoFiscal: 'boolean',
        contrapartidas: 'array',
        impuestos: 'array'
    };
    
    // Verificar campos requeridos
    for (const [field, expectedType] of Object.entries(requiredFields)) {
        if (!(field in invoice)) {
            errors.push(`Campo requerido faltante: ${field}`);
            continue;
        }
        
        const value = invoice[field];
        const actualType = Array.isArray(value) ? 'array' : typeof value;
        
        if (actualType !== expectedType) {
            errors.push(`Campo ${field}: tipo esperado ${expectedType}, recibido ${actualType}`);
        }
    }
    
    // Validar valores específicos
    if (invoice.division && !Object.values(IMAC.DIVISIONS).includes(invoice.division)) {
        errors.push(`División inválida: ${invoice.division}. Valores válidos: ${Object.values(IMAC.DIVISIONS).join(', ')}`);
    }
    
    if (invoice.tipo && !Object.values(IMAC.TIPOS).includes(invoice.tipo)) {
        errors.push(`Tipo inválido: ${invoice.tipo}. Valores válidos: ${Object.values(IMAC.TIPOS).join(', ')}`);
    }
    
    if (invoice.moneda && !Object.values(IMAC.MONEDAS).includes(invoice.moneda)) {
        errors.push(`Moneda inválida: ${invoice.moneda}. Valores válidos: ${Object.values(IMAC.MONEDAS).join(', ')}`);
    }
    
    if (invoice.condicionDePago && !Object.values(IMAC.CONDICIONES_PAGO).includes(invoice.condicionDePago)) {
        errors.push(`Condición de pago inválida: ${invoice.condicionDePago}. Valores válidos: ${Object.values(IMAC.CONDICIONES_PAGO).join(', ')}`);
    }
    
    // Validar contrapartidas
    if (Array.isArray(invoice.contrapartidas)) {
        invoice.contrapartidas.forEach((contrapartida, index) => {
            if (!contrapartida.cuenta || typeof contrapartida.cuenta !== 'number') {
                errors.push(`Contrapartida ${index}: cuenta debe ser numérica`);
            }
            if (!contrapartida.importe || typeof contrapartida.importe !== 'number') {
                errors.push(`Contrapartida ${index}: importe debe ser numérico`);
            }
        });
    }
    
    // Validar impuestos
    if (Array.isArray(invoice.impuestos)) {
        invoice.impuestos.forEach((impuesto, index) => {
            if (!impuesto.tipo || typeof impuesto.tipo !== 'number') {
                errors.push(`Impuesto ${index}: tipo debe ser numérico`);
            }
            if (!impuesto.alicuota || typeof impuesto.alicuota !== 'number') {
                errors.push(`Impuesto ${index}: alicuota debe ser numérica`);
            }
            if (!impuesto.importe || typeof impuesto.importe !== 'number') {
                errors.push(`Impuesto ${index}: importe debe ser numérico`);
            }
        });
    }
    
    // Validar fechas
    const dateFields = ['fecha', 'fechaProveedor', 'fechaRecepcion', 'fechaDeAlta'];
    dateFields.forEach(field => {
        if (invoice[field]) {
            const date = new Date(invoice[field]);
            if (isNaN(date.getTime())) {
                errors.push(`Campo ${field}: fecha inválida: ${invoice[field]}`);
            }
        }
    });
    
    // Validar importes
    const amountFields = ['importeSinImpuestosOrigen', 'importeSinImpuestosLocal', 'importeTotalOrigen', 'importeTotalLocal'];
    amountFields.forEach(field => {
        if (invoice[field] !== undefined && (isNaN(invoice[field]) || invoice[field] < 0)) {
            errors.push(`Campo ${field}: importe inválido: ${invoice[field]}`);
        }
    });
    
    // Warnings para campos opcionales
    if (!invoice.numeroCAI) {
        warnings.push('Campo numeroCAI no presente (opcional)');
    }
    
    if (!invoice.fechaVencimientoCAI) {
        warnings.push('Campo fechaVencimientoCAI no presente (opcional)');
    }
    
    return {
        isValid: errors.length === 0,
        errors,
        warnings,
        invoice: invoice.referenciaProveedor || 'UNKNOWN'
    };
}

/**
 * Validar múltiples invoices
 */
function validateInvoices(invoices) {
    const results = [];
    
    invoices.forEach((invoice, index) => {
        const validation = validateInvoiceForImac(invoice);
        results.push({
            index,
            ...validation
        });
    });
    
    return results;
}

/**
 * Mostrar resumen de validación
 */
function showValidationSummary(validationResults) {
    const total = validationResults.length;
    const valid = validationResults.filter(r => r.isValid).length;
    const invalid = total - valid;
    
    console.log(`\n📊 RESUMEN DE VALIDACIÓN:`);
    console.log(`   📋 Total de invoices: ${total}`);
    console.log(`   ✅ Válidos: ${valid}`);
    console.log(`   ❌ Inválidos: ${invalid}`);
    
    if (invalid > 0) {
        console.log(`\n❌ INVOICES CON ERRORES:`);
        validationResults
            .filter(r => !r.isValid)
            .forEach(result => {
                console.log(`\n📄 Invoice ${result.index + 1}: ${result.invoice}`);
                result.errors.forEach(error => {
                    console.log(`   ❌ ${error}`);
                });
            });
    }
    
    if (validationResults.some(r => r.warnings.length > 0)) {
        console.log(`\n⚠️  ADVERTENCIAS:`);
        validationResults.forEach(result => {
            if (result.warnings.length > 0) {
                console.log(`\n📄 Invoice ${result.index + 1}: ${result.invoice}`);
                result.warnings.forEach(warning => {
                    console.log(`   ⚠️  ${warning}`);
                });
            }
        });
    }
    
    return {
        total,
        valid,
        invalid,
        results: validationResults
    };
}

// Ejecutar si se llama directamente
if (require.main === module) {
    console.log('🔍 VALIDADOR DE INVOICES PARA IMAC\n');
    
    // Ejemplo de uso
    const sampleInvoice = {
        habilitado: true,
        division: 1,
        tipo: 1,
        proveedor: 'PROVEEDOR_EJEMPLO',
        moneda: 1,
        condicionDePago: 1,
        descripcion: 'Factura de ejemplo',
        signo: 1,
        cotizacion: 1,
        referenciaProveedor: 'INV_EJEMPLO_001',
        fecha: '2024-01-15',
        fechaProveedor: '2024-01-15',
        fechaRecepcion: '2024-01-15',
        fechaDeAlta: '2024-01-15',
        calculaImportesMonedaLocal: true,
        origen: 'XTTRACT',
        importeSinImpuestosOrigen: 1000.00,
        importeSinImpuestosLocal: 1000.00,
        importeTotalOrigen: 1210.00,
        importeTotalLocal: 1210.00,
        impresoFiscal: false,
        contrapartidas: [
            {
                cuenta: 4000000000,
                importe: 1210.00,
                descripcion: 'Proveedores'
            }
        ],
        impuestos: [
            {
                tipo: 1,
                alicuota: 21,
                importe: 210.00,
                descripcion: 'IVA 21%'
            }
        ]
    };
    
    console.log('🧪 Validando invoice de ejemplo...');
    const validation = validateInvoiceForImac(sampleInvoice);
    
    if (validation.isValid) {
        console.log(`✅ Invoice válido: ${validation.invoice}`);
    } else {
        console.log(`❌ Invoice inválido: ${validation.invoice}`);
        validation.errors.forEach(error => {
            console.log(`   ❌ ${error}`);
        });
    }
    
    if (validation.warnings.length > 0) {
        console.log('\n⚠️  Advertencias:');
        validation.warnings.forEach(warning => {
            console.log(`   ⚠️  ${warning}`);
        });
    }
}

module.exports = {
    validateInvoiceForImac,
    validateInvoices,
    showValidationSummary
};

