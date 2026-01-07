// ============================================================================
// NODO 10: MAPEAR DIVISIÓN
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// ============================================================================
// FUNCIONES AUXILIARES
// ============================================================================

/**
 * Mapea división del cliente
 * Retorna: { success: boolean, division: string, error: string }
 */
function mapClientToDivision(clientTaxId, styleDivisionRaw, divisionPorCuit) {
    if (!clientTaxId) {
        return { 
            success: false, 
            division: null, 
            error: 'CUIT del cliente no proporcionado' 
        };
    }
    
    // Primero verificar si hay style válido
    if (styleDivisionRaw !== undefined && styleDivisionRaw !== null && String(styleDivisionRaw).trim() !== '') {
        const styleStr = String(styleDivisionRaw).trim();
        const isNumeric = /^\d+$/.test(styleStr);
        const styleNum = isNumeric ? Number(styleStr) : NaN;
        const isSmallintRange = isNumeric && styleNum >= 0 && styleNum <= 32767;
        
        if (isSmallintRange) {
            return { success: true, division: String(styleNum) };
        }
    }
    
    // Si no hay style válido, buscar en mapeo por CUIT
    const normalizedCuit = clientTaxId.replace(/[-\s]/g, '');
    
    if (divisionPorCuit && Array.isArray(divisionPorCuit)) {
        for (const registro of divisionPorCuit) {
            if (registro.CUIT && registro.CUIT !== '-') {
                const normalizedRegistroCuit = registro.CUIT.replace(/[-\s]/g, '');
                if (normalizedCuit === normalizedRegistroCuit) {
                    const division = registro.División?.toString();
                    return { success: true, division: division };
                }
            }
        }
    }
    
    return { 
        success: false, 
        division: null, 
        error: `CUIT cliente ${clientTaxId} no encontrado en tabla de divisiones` 
    };
}

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json;

// Obtener divisiones desde el nodo DataTable anterior
// IMPORTANTE: Asegúrate de que el nombre del nodo DataTable coincida exactamente
// Si el nodo se llama diferente, cambia 'Obtener Divisiones' por el nombre correcto
let divisionesData;
try {
    divisionesData = $('Obtener Divisiones').all();
} catch (error) {
    // Si no se encuentra el nodo, intentar con otro nombre común
    try {
        divisionesData = $('Divisiones por CUIT').all();
    } catch (e) {
        // Si aún no se encuentra, usar array vacío
        console.warn('No se pudo obtener divisiones del DataTable. Usando array vacío.');
        divisionesData = [];
    }
}

// Mapear los datos del DataTable al formato esperado
const divisionPorCuit = divisionesData.map(item => ({
    CUIT: item.json.CUIT || item.json.cuit || item.json.CUIT || '',
    División: item.json.División || item.json.division || item.json.Division || ''
}));

// Obtener el style de la factura (si existe)
const styleDivisionRaw = invoice.extras?.style;

// Mapear la división
const divisionResult = mapClientToDivision(
    invoice.client_tax_id,
    styleDivisionRaw,
    divisionPorCuit
);

// Si no se pudo mapear la división, marcar para error
if (!divisionResult.success) {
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

// Si se mapeó correctamente, continuar con el procesamiento
return {
    json: {
        ...invoice,
        __division: divisionResult.division
    }
};








