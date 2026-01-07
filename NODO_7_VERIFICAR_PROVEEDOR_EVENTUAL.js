// ============================================================================
// NODO 7: VERIFICAR PROVEEDOR EVENTUAL
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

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
 * Verifica si es proveedor eventual
 * Retorna: { nombre, cuit, cuitSinGuiones } o null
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

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// Obtener proveedores eventuales desde el nodo DataTable anterior
// IMPORTANTE: Asegúrate de que el nombre del nodo DataTable coincida exactamente
// Si el nodo se llama diferente, cambia 'Obtener Proveedores Eventuales' por el nombre correcto
let proveedoresEventualesData;
try {
    proveedoresEventualesData = $('Obtener Proveedores Eventuales').all();
} catch (error) {
    // Si no se encuentra el nodo, intentar con otro nombre común
    try {
        proveedoresEventualesData = $('Proveedores Eventuales').all();
    } catch (e) {
        // Si aún no se encuentra, usar array vacío
        console.warn('No se pudo obtener proveedores eventuales del DataTable. Usando array vacío.');
        proveedoresEventualesData = [];
    }
}

// Mapear los datos del DataTable al formato esperado
const proveedoresEventuales = proveedoresEventualesData.map(item => ({
    Proveedor: item.json.Proveedor || item.json.proveedor || item.json.Proveedor || '',
    CUIT: item.json.CUIT || item.json.cuit || item.json.CUIT || ''
}));

// Verificar si el proveedor de la factura es eventual
const proveedorEventual = esProveedorEventual(invoice.provider_tax_id, proveedoresEventuales);

// Si es proveedor eventual, usar ID fijo "2765", sino dejar null para buscar en IMAC
return {
    json: {
        ...invoice,
        __proveedorEventual: proveedorEventual,
        __proveedorId: proveedorEventual ? "2765" : null
    }
};








