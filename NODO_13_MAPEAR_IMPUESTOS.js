// ============================================================================
// NODO 13: MAPEAR IMPUESTOS
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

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
 * Mapea impuestos de Xtract a formato IMAC
 * Retorna: { impuestos: Array, impuestosNoMapeados: Array }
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
            console.log(`ℹ️  Ignorando impuesto interno: ${tax.key}`);
            return;
        }
        
        const impuestoAmount = parseFloat(tax.amount || 0);
        
        let tasa = 0;
        if (subtotalSinIva > 0 && impuestoAmount > 0) {
            tasa = Math.round((impuestoAmount / subtotalSinIva) * 10000) / 100;
        }

        // Buscar en el mapeo (case-sensitive primero, luego case-insensitive)
        let taxMappingData = taxMapping[tax.key];
        
        // Si no se encuentra, intentar búsqueda case-insensitive
        if (!taxMappingData) {
            const taxKeyLower = tax.key.toLowerCase();
            for (const [key, value] of Object.entries(taxMapping)) {
                if (key.toLowerCase() === taxKeyLower) {
                    taxMappingData = value;
                    console.log(`⚠️  Mapeo encontrado con búsqueda case-insensitive: "${tax.key}" -> "${key}"`);
                    break;
                }
            }
        }
        
        if (taxMappingData) {
            console.log(`✅ Mapeando impuesto: "${tax.key}" -> ${taxMappingData.IMPE_IMPUESTO} (${taxMappingData.CIMP_CATEGORIA_IMP})`);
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
            console.warn(`❌ NO se encontró mapeo para: "${tax.key}"`);
            console.warn(`   Claves disponibles en mapeo:`, Object.keys(taxMapping).join(', '));
            impuestosNoMapeados.push({
                key: tax.key,
                amount: impuestoAmount,
                tasa: tasa
            });
        }
    });

    return { impuestos, impuestosNoMapeados };
}

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// Obtener mapeo de impuestos desde el nodo DataTable anterior
// IMPORTANTE: Asegúrate de que el nombre del nodo DataTable coincida exactamente
// Si el nodo se llama diferente, cambia 'Obtener Mapeo de Impuestos' por el nombre correcto
let impuestosData;
try {
    impuestosData = $('Obtener Mapeo de Impuestos').all();
} catch (error) {
    // Si no se encuentra el nodo, intentar con otro nombre común
    try {
        impuestosData = $('Mapeo Xtract Impuestos').all();
    } catch (e) {
        // Si aún no se encuentra, usar array vacío
        console.warn('No se pudo obtener mapeo de impuestos del DataTable. Usando objeto vacío.');
        impuestosData = [];
    }
}

console.log('='.repeat(80));
console.log('🔍 NODO 13: Mapear Impuestos - Diagnóstico');
console.log('='.repeat(80));
console.log(`📊 Registros obtenidos del DataTable: ${impuestosData.length}`);

// Convertir array de datatable a objeto de mapeo
// Verificar diferentes nombres de columnas posibles
const taxMapping = {};
impuestosData.forEach((item, index) => {
    // Intentar diferentes nombres de columnas para la clave
    const key = item.json.key || 
                item.json.Key || 
                item.json.KEY || 
                item.json.key_xtract || 
                item.json.Key_Xtract ||
                item.json.KEY_XTRACT;
    
    // Log del primer item para ver la estructura
    if (index === 0) {
        console.log('📋 Estructura del primer registro del DataTable:');
        console.log('   Columnas disponibles:', Object.keys(item.json).join(', '));
        console.log('   Valores:', JSON.stringify(item.json, null, 2));
    }
    
    if (key) {
        taxMapping[key] = {
            IMPE_IMPUESTO: item.json.IMPE_IMPUESTO || 
                          item.json.impe_impuesto || 
                          item.json.Impe_Impuesto ||
                          item.json.IMPE_IMPUESTO,
            CIMP_CATEGORIA_IMP: item.json.CIMP_CATEGORIA_IMP || 
                               item.json.cimp_categoria_imp || 
                               item.json.Cimp_Categoria_Imp ||
                               item.json.CIMP_CATEGORIA_IMP
        };
        console.log(`✅ Mapeo agregado: "${key}" -> ${taxMapping[key].IMPE_IMPUESTO} (${taxMapping[key].CIMP_CATEGORIA_IMP})`);
    } else {
        console.warn(`⚠️  Registro ${index + 1} no tiene clave válida. Columnas:`, Object.keys(item.json).join(', '));
    }
});

console.log(`📊 Total de mapeos cargados: ${Object.keys(taxMapping).length}`);
console.log(`📋 Claves disponibles en mapeo:`, Object.keys(taxMapping).join(', '));
console.log('='.repeat(80));

// Mapear impuestos
const taxMappingResult = mapImpuestos(invoice, taxMapping);

console.log('='.repeat(80));
console.log('📊 RESULTADO DEL MAPEO:');
console.log(`   ✅ Impuestos mapeados: ${taxMappingResult.impuestos.length}`);
console.log(`   ❌ Impuestos NO mapeados: ${taxMappingResult.impuestosNoMapeados.length}`);
if (taxMappingResult.impuestosNoMapeados.length > 0) {
    console.log('   Impuestos no mapeados:');
    taxMappingResult.impuestosNoMapeados.forEach(tax => {
        console.log(`      - ${tax.key}: $${tax.amount} (${tax.tasa}%)`);
    });
}
console.log('='.repeat(80));

// Retornar resultado con impuestos mapeados y no mapeados
return {
    json: {
        ...invoice,
        __impuestos: taxMappingResult.impuestos,
        __impuestosNoMapeados: taxMappingResult.impuestosNoMapeados
    }
};




