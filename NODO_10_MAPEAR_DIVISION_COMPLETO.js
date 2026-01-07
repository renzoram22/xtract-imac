// ============================================================================
// NODO 10: MAPEAR DIVISIÓN
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

/**
 * Mapea cliente a división según CUIT y estilo
 */
function mapClientToDivision(clientTaxId, styleDivisionRaw, divisionPorCuit) {
    if (!clientTaxId) {
        return {
            success: false,
            error: 'No se proporcionó CUIT del cliente'
        };
    }

    // Limpiar CUIT (remover guiones y espacios)
    const cuitLimpio = String(clientTaxId).replace(/[-\s]/g, '');

    // Buscar en el mapeo por CUIT
    const divisionEncontrada = divisionPorCuit.find(d => {
        const cuitMapeo = String(d.CUIT || d.cuit || '').replace(/[-\s]/g, '');
        return cuitMapeo === cuitLimpio;
    });

    if (divisionEncontrada) {
        const division = String(divisionEncontrada.División || divisionEncontrada.division || '').trim();
        if (division) {
            return {
                success: true,
                division: division
            };
        }
    }

    // Si no se encuentra por CUIT, intentar por estilo
    if (styleDivisionRaw) {
        const styleDivision = String(styleDivisionRaw).trim();
        if (styleDivision) {
            return {
                success: true,
                division: styleDivision
            };
        }
    }

    // Si no se encuentra, retornar error
    return {
        success: false,
        error: `No se encontró división para CUIT: ${clientTaxId}${styleDivisionRaw ? ` ni para estilo: ${styleDivisionRaw}` : ''}`
    };
}

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

console.log('='.repeat(80));
console.log('🔍 NODO 10: Mapear División');
console.log('='.repeat(80));
console.log(`📋 Factura ID: ${invoice.id || invoice.number || 'N/A'}`);
console.log(`📋 CUIT Cliente: ${invoice.client_tax_id || 'N/A'}`);
console.log(`📋 Style Division: ${invoice.extras?.style || 'N/A'}`);
console.log('='.repeat(80));

// Validar que tenemos el CUIT del cliente
if (!invoice.client_tax_id) {
    console.error('❌ ERROR: No se encontró CUIT del cliente');
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'missing_client_tax_id',
            __errorMessage: 'No se encontró CUIT del cliente en la factura'
        }
    };
}

// Obtener divisiones desde el nodo DataTable anterior
let divisionesData;
try {
    divisionesData = $('Obtener Divisiones').all();
    console.log(`📊 Divisiones obtenidas del DataTable: ${divisionesData.length} registros`);
} catch (error) {
    console.error('❌ ERROR: No se pudo obtener divisiones del DataTable');
    console.error(`   Error: ${error.message}`);
    console.error(`   Asegúrate de que el nodo "Obtener Divisiones" esté conectado antes de este nodo`);
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'datatable_error',
            __errorMessage: `Error obteniendo divisiones del DataTable: ${error.message}`
        }
    };
}

// Mapear los datos del DataTable al formato esperado
const divisionPorCuit = divisionesData.map(item => {
    const cuit = item.json.CUIT || item.json.cuit || '';
    const division = item.json.División || item.json.division || item.json.Division || '';
    return {
        CUIT: cuit,
        División: division
    };
}).filter(item => item.CUIT && item.División); // Filtrar items vacíos

console.log(`📊 Divisiones válidas mapeadas: ${divisionPorCuit.length}`);

// Si no hay divisiones válidas, mostrar advertencia
if (divisionPorCuit.length === 0) {
    console.warn('⚠️  ADVERTENCIA: No se encontraron divisiones válidas en el DataTable');
    console.warn('   Verificar que el DataTable tenga las columnas: CUIT y División');
}

// Mapear la división
const styleDivisionRaw = invoice.extras?.style;
const divisionResult = mapClientToDivision(
    invoice.client_tax_id,
    styleDivisionRaw,
    divisionPorCuit
);

console.log(`🔍 Resultado del mapeo:`);
console.log(`   - Success: ${divisionResult.success}`);
if (divisionResult.success) {
    console.log(`   - División encontrada: ${divisionResult.division}`);
} else {
    console.log(`   - Error: ${divisionResult.error}`);
}

// Si no se encontró la división, retornar error
if (!divisionResult.success) {
    console.error('❌ ERROR: No se pudo mapear la división');
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'division_not_found',
            __errorMessage: divisionResult.error
        }
    };
}

// Agregar la división al invoice
const invoiceWithDivision = {
    ...invoice,
    __division: divisionResult.division
};

console.log('='.repeat(80));
console.log('✅ División mapeada exitosamente');
console.log(`   - División: ${divisionResult.division}`);
console.log('='.repeat(80));

return {
    json: invoiceWithDivision
};



