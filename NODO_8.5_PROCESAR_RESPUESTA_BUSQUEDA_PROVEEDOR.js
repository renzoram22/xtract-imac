// ============================================================================
// NODO 8.5: PROCESAR RESPUESTA DE BÚSQUEDA DE PROVEEDOR
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ⚠️ IMPORTANTE: En n8n, cuando un HTTP Request devuelve respuesta,
// el $input.item.json contiene SOLO la respuesta del HTTP Request.
// Necesitamos obtener el invoice original desde el nodo anterior (7.5)

// Intentar obtener el invoice desde el nodo 7.5 (Preparar Búsqueda)
let invoice;
try {
    // Obtener desde el nodo que preparó la búsqueda
    invoice = $('Preparar Búsqueda de Proveedor').item.json;
} catch (error) {
    // Si no se encuentra, intentar desde otros nodos anteriores
    try {
        invoice = $('Verificar Proveedor Eventual').item.json;
    } catch (e) {
        // Si aún no se encuentra, usar el input (aunque no debería pasar)
        console.warn('⚠️  No se pudo obtener invoice desde nodos anteriores. Usando input.');
        invoice = $input.item.json;
    }
}

// Log de diagnóstico
console.log('='.repeat(80));
console.log('🔍 NODO 8.5: Procesar Respuesta de Búsqueda de Proveedor');
console.log('='.repeat(80));
console.log(`📋 Factura ID: ${invoice.id || invoice.number || 'N/A'}`);
console.log(`📋 Campos disponibles en invoice:`, Object.keys(invoice).filter(k => !k.startsWith('__')).join(', '));
console.log(`📋 Campos internos (__):`, Object.keys(invoice).filter(k => k.startsWith('__')).join(', '));
console.log('='.repeat(80));

// Si se debe saltar la búsqueda (proveedor eventual)
if (invoice.__skipProviderSearch) {
    console.log('✅ Búsqueda saltada (proveedor eventual). Pasando invoice sin cambios.');
    return {
        json: invoice
    };
}

// Obtener la respuesta del HTTP Request (nodo 8)
const httpResponse = $input.item.json;

// Verificar si hay error en la respuesta HTTP
if (httpResponse.error || httpResponse.statusCode >= 400) {
    console.error('❌ Error en respuesta HTTP:', httpResponse.error || httpResponse.statusCode);
    return {
        json: {
            ...invoice, // Preservar TODA la información del invoice
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'provider_search_error',
            __errorMessage: httpResponse.error || `Error HTTP ${httpResponse.statusCode} al buscar proveedor en IMAC`
        }
    };
}

// Verificar si se encontró el proveedor
// La respuesta puede venir en diferentes formatos según n8n
const responseData = httpResponse.body || httpResponse.json || httpResponse;

console.log('📥 Respuesta recibida:', JSON.stringify(responseData, null, 2).substring(0, 500));

if (responseData && responseData.response && Array.isArray(responseData.response) && responseData.response.length > 0) {
    const proveedor = responseData.response[0];
    console.log(`✅ Proveedor encontrado: ${proveedor.nombre || proveedor.nombre_completo} (ID: ${proveedor.id})`);
    
    // ⚠️ IMPORTANTE: Preservar TODA la información del invoice usando spread operator
    // Esto incluye todos los campos agregados en nodos anteriores:
    // - __amountValidation (del nodo 4)
    // - __proveedorEventual (del nodo 7)
    // - __division (del nodo 10)
    // - __contrapartidas (del nodo 11)
    // - __impuestos (del nodo 13) - aunque aún no se haya ejecutado
    // - Y cualquier otro campo agregado en el flujo
    const result = {
        ...invoice, // Preservar TODA la información (incluyendo __impuestos si ya existe)
        __proveedorId: String(proveedor.id),
        __proveedorNombre: proveedor.nombre || proveedor.nombre_completo
    };
    
    console.log('📤 Resultado final - Campos preservados:');
    console.log('   - Campos normales:', Object.keys(result).filter(k => !k.startsWith('__')).length);
    console.log('   - Campos internos (__):', Object.keys(result).filter(k => k.startsWith('__')).join(', '));
    console.log('   - Tiene __impuestos?', !!result.__impuestos);
    console.log('   - Tiene __contrapartidas?', !!result.__contrapartidas);
    console.log('   - Tiene __amountValidation?', !!result.__amountValidation);
    console.log('='.repeat(80));
    
    return {
        json: result
    };
} else {
    // Proveedor no encontrado
    console.error(`❌ Proveedor no encontrado con CUIT: ${invoice.__formattedCuit || invoice.provider_tax_id}`);
    return {
        json: {
            ...invoice, // Preservar TODA la información del invoice
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'provider_not_found',
            __errorMessage: `Proveedor no encontrado en IMAC con CUIT: ${invoice.__formattedCuit || invoice.provider_tax_id}`
        }
    };
}





