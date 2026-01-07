// ============================================================================
// NODO 7.5: PREPARAR BÚSQUEDA DE PROVEEDOR (solo si no es eventual)
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

/**
 * Formatea un CUIT agregando guiones: XX-XXXXXXXX-X
 * @param {string} cuit - CUIT sin guiones o con guiones
 * @returns {string} CUIT formateado con guiones
 */
function formatCuitWithDashes(cuit) {
    if (!cuit || typeof cuit !== 'string') return cuit;
    
    // Remover todos los guiones existentes
    const cleanCuit = cuit.replace(/-/g, '');
    
    // Verificar que tenga 11 dígitos
    if (cleanCuit.length !== 11) {
        console.warn(`⚠️  CUIT inválido (debe tener 11 dígitos): ${cuit}`);
        return cuit; // Retornar original si no es válido
    }
    
    // Formatear con guiones: XX-XXXXXXXX-X
    return `${cleanCuit.slice(0, 2)}-${cleanCuit.slice(2, 10)}-${cleanCuit.slice(10)}`;
}

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// Log de diagnóstico
console.log('='.repeat(80));
console.log('🔍 NODO 7.5: Preparar Búsqueda de Proveedor');
console.log('='.repeat(80));
console.log(`📋 Factura ID: ${invoice.id || invoice.number || 'N/A'}`);
console.log(`📋 CUIT Proveedor: ${invoice.provider_tax_id || 'N/A'}`);
console.log(`📋 Proveedor ID actual: ${invoice.__proveedorId || 'N/A'}`);
console.log('='.repeat(80));

// Si ya tiene proveedorId (es eventual), saltar búsqueda
if (invoice.__proveedorId) {
    console.log('✅ Proveedor ya asignado (proveedor eventual). Saltando búsqueda.');
    return {
        json: {
            ...invoice,
            __skipProviderSearch: true
        }
    };
}

// Validar que tenga CUIT
const cuit = invoice.provider_tax_id;
if (!cuit) {
    console.error('❌ ERROR: CUIT del proveedor no proporcionado');
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'provider_tax_id_missing',
            __errorMessage: 'CUIT del proveedor no proporcionado',
            __skipProviderSearch: true
        }
    };
}

// Formatear CUIT con guiones
const formattedCuit = formatCuitWithDashes(cuit);
console.log(`📝 CUIT formateado: ${formattedCuit}`);

// Construir la URL para el HTTP Request
const baseUrl = $env.IMAC_BASE_URL || 'http://app.brandteam.com.ar:9190';
const token = $env.IMAC_API_TOKEN;

if (!token) {
    console.error('❌ ERROR: IMAC_API_TOKEN no configurado en variables de entorno');
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_token',
            __errorMessage: 'IMAC_API_TOKEN no configurado en variables de entorno',
            __skipProviderSearch: true
        }
    };
}

const searchUrl = `${baseUrl}/api/requests/buscar/proveedores.json?cuit=${encodeURIComponent(formattedCuit)}&token=${token}`;

console.log(`🔗 URL de búsqueda preparada: ${searchUrl.replace(token, 'TOKEN_HIDDEN')}`);
console.log('='.repeat(80));

return {
    json: {
        ...invoice,
        __searchUrl: searchUrl,
        __formattedCuit: formattedCuit,
        __skipProviderSearch: false
    }
};





