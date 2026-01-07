// ============================================================================
// NODO 7: VERIFICAR PROVEEDOR EVENTUAL - VERSIÓN CON JSON HARDCODEADO
// ============================================================================

// JSON hardcodeado de proveedores eventuales
const PROVEEDORES_EVENTUALES = [
    {
        "Proveedor": "Exolgan",
        "CUIT": "30-59057897-1",
        "Notas": ""
    },
    {
        "Proveedor": "Terminales Río de La Plata",
        "CUIT": "30-67819180-5",
        "Notas": ""
    },
    {
        "Proveedor": "Aerolíneas Argentinas",
        "CUIT": "30-64140555-4",
        "Notas": ""
    },
    {
        "Proveedor": "UPS",
        "CUIT": "30-70094095-7",
        "Notas": ""
    },
    {
        "Proveedor": "Terminal 4",
        "CUIT": "30-67819616-5",
        "Notas": ""
    },
    {
        "Proveedor": "Terminal 7",
        "CUIT": "30-70703678-4",
        "Notas": ""
    },
    {
        "Proveedor": "DHL",
        "CUIT": "",
        "Notas": "Diferenciar eventual del global insertando una Referencia en el comprobante"
    },
    {
        "Proveedor": "Hiperbaires S.R.L.",
        "CUIT": "30-66340939-1",
        "Notas": ""
    },
    {
        "Proveedor": "Defibe S.A.",
        "CUIT": "30-71080374-5",
        "Notas": ""
    },
    {
        "Proveedor": "Aeropuertos Argentina 2000",
        "CUIT": "30-69617058-0",
        "Notas": ""
    },
    {
        "Proveedor": "SENASA",
        "CUIT": "30-68838454-7",
        "Notas": ""
    }
];

/**
 * Formatea CUIT con guiones: XX-XXXXXXXX-X
 */
function formatearCuitConGuiones(cuit) {
    if (!cuit || typeof cuit !== 'string') return cuit;
    const cleanCuit = cuit.replace(/-/g, '');
    if (cleanCuit.length !== 11) return cuit;
    return `${cleanCuit.slice(0, 2)}-${cleanCuit.slice(2, 10)}-${cleanCuit.slice(10)}`;
}

/**
 * Limpia CUIT sin guiones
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
const invoice = $input.item.json || $json;

console.log('='.repeat(80));
console.log('🔍 NODO 7: Verificar Proveedor Eventual');
console.log('='.repeat(80));
console.log(`📋 Factura ID: ${invoice.id || invoice.number || 'N/A'}`);
console.log(`📋 CUIT Proveedor: ${invoice.provider_tax_id || 'N/A'}`);
console.log('='.repeat(80));

// Verificar si el proveedor de la factura es eventual
const proveedorEventual = esProveedorEventual(invoice.provider_tax_id, PROVEEDORES_EVENTUALES);

if (proveedorEventual) {
    console.log(`✅ Proveedor eventual detectado: ${proveedorEventual.nombre}`);
    console.log(`   - CUIT: ${proveedorEventual.cuit}`);
    console.log(`   - Usando proveedor ID fijo: 2765`);
} else {
    console.log(`ℹ️  Proveedor NO es eventual. Se buscará en IMAC.`);
}

console.log('='.repeat(80));

// Si es proveedor eventual, usar ID fijo "2765", sino dejar null para buscar en IMAC
return {
    json: {
        ...invoice,
        __proveedorEventual: proveedorEventual,
        __proveedorId: proveedorEventual ? "2765" : null
    }
};



