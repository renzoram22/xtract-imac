// ============================================================================
// NODO 8: BUSCAR PROVEEDOR EN IMAC (si no es eventual)
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

/**
 * Formatea un CUIT agregando guiones: XX-XXXXXXXX-X
 */
function formatCuitWithDashes(cuit) {
    if (!cuit || typeof cuit !== 'string') return cuit;
    const cleanCuit = cuit.replace(/-/g, '');
    if (cleanCuit.length !== 11) return cuit;
    return `${cleanCuit.slice(0, 2)}-${cleanCuit.slice(2, 10)}-${cleanCuit.slice(10)}`;
}

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// Si ya tiene proveedorId (es eventual), saltar búsqueda
if (invoice.__proveedorId) {
    return {
        json: invoice
    };
}

// Buscar proveedor en IMAC
const cuit = invoice.provider_tax_id;

if (!cuit) {
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'provider_tax_id_missing',
            __errorMessage: 'CUIT del proveedor no proporcionado'
        }
    };
}

// Formatear CUIT con guiones
const formattedCuit = formatCuitWithDashes(cuit);
const searchUrl = `http://app.brandteam.com.ar:9190/api/requests/buscar/proveedores.json?cuit=${encodeURIComponent(formattedCuit)}&token=${$env.IMAC_API_TOKEN}`;

try {
    // Usar fetch en lugar de axios (n8n no soporta require de módulos externos)
    const response = await fetch(searchUrl, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json'
        },
        // timeout se maneja diferente en fetch, usar AbortController si es necesario
    });

    // Verificar si la respuesta es exitosa
    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
    }

    // Parsear la respuesta JSON
    const data = await response.json();

    // Verificar si se encontró el proveedor
    if (data && data.response && Array.isArray(data.response) && data.response.length > 0) {
        const proveedor = data.response[0];
        return {
            json: {
                ...invoice,
                __proveedorId: String(proveedor.id),
                __proveedorNombre: proveedor.nombre
            }
        };
    } else {
        // Proveedor no encontrado - marcar para error
        return {
            json: {
                ...invoice,
                __skipProcessing: true,
                __status: 'error',
                __errorType: 'provider_not_found',
                __errorMessage: `Proveedor no encontrado en IMAC con CUIT: ${cuit}`
            }
        };
    }
} catch (error) {
    // Error al buscar proveedor
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'provider_search_error',
            __errorMessage: error.message || 'Error desconocido al buscar proveedor en IMAC'
        }
    };
}

