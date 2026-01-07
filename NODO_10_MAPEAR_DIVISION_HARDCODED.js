// ============================================================================
// NODO 10: MAPEAR DIVISIÓN - VERSIÓN CON JSON HARDCODEADO
// ============================================================================

// JSON hardcodeado de divisiones por CUIT
const DIVISION_POR_CUIT = [
    { "Sociedad": "ALL SAINTS SA", "CUIT": "30714350184", "División": 1001 },
    { "Sociedad": "BRAKU SA", "CUIT": "30710811160", "División": 3 },
    { "Sociedad": "BTSHOPS SAS", "CUIT": "30715847929", "División": 4001 },
    { "Sociedad": "CICLES MATE SRL", "CUIT": "33714940819", "División": 3001 },
    { "Sociedad": "NEXT SEASON SRL", "CUIT": "30712223797", "División": 2001 },
    { "Sociedad": "OBLIMAR SA", "CUIT": "30708051531", "División": 6001 },
    { "Sociedad": "PSYCLE SA", "CUIT": "30718431693", "División": 8001 },
    { "Sociedad": "SPORTIFY", "CUIT": "33718544349", "División": 9001 },
    { "Sociedad": "SUOLA SA", "CUIT": "33709483779", "División": 7001 },
    { "Sociedad": "BRAKU", "CUIT": "-", "División": 39 },
    { "Sociedad": "ALL SAINTS", "CUIT": "-", "División": 1099 },
    { "Sociedad": "NEXT SEASON", "CUIT": "-", "División": 2099 },
    { "Sociedad": "OBLIMAR", "CUIT": "-", "División": 6099 },
    { "Sociedad": "BT SHOPS", "CUIT": "-", "División": 4099 },
    { "Sociedad": "OBLIMAR", "CUIT": "-", "División": 6099 },
    { "Sociedad": "CICLES", "CUIT": "-", "División": 3099 },
    { "Sociedad": "PSYCLES", "CUIT": "-", "División": 8099 },
    { "Sociedad": "SPORTIFY", "CUIT": "-", "División": 9099 }
];

function mapClientToDivision(clientTaxId, styleDivisionRaw, divisionPorCuit) {
    if (!clientTaxId) {
        return { 
            success: false, 
            division: null, 
            error: 'CUIT del cliente no proporcionado' 
        };
    }
    
    // Primero verificar si hay style válido (pero solo si es numérico y está en rango)
    if (styleDivisionRaw !== undefined && styleDivisionRaw !== null && String(styleDivisionRaw).trim() !== '') {
        const styleStr = String(styleDivisionRaw).trim();
        const isNumeric = /^\d+$/.test(styleStr);
        const styleNum = isNumeric ? Number(styleStr) : NaN;
        const isSmallintRange = isNumeric && styleNum >= 0 && styleNum <= 32767;
        
        if (isSmallintRange) {
            console.log(`✅ Usando división del style: ${styleNum}`);
            return { success: true, division: String(styleNum) };
        }
    }
    
    // Si no hay style válido, buscar en mapeo por CUIT
    const normalizedCuit = String(clientTaxId).replace(/[-\s]/g, '');
    
    console.log(`🔍 Buscando división para CUIT normalizado: ${normalizedCuit}`);
    console.log(`📊 Total de registros: ${divisionPorCuit?.length || 0}`);
    
    if (divisionPorCuit && Array.isArray(divisionPorCuit)) {
        for (const registro of divisionPorCuit) {
            const registroCuit = registro.CUIT || registro.cuit || '';
            if (registroCuit && registroCuit !== '-' && registroCuit !== 'null' && registroCuit !== 'Null') {
                const normalizedRegistroCuit = String(registroCuit).replace(/[-\s]/g, '');
                if (normalizedCuit === normalizedRegistroCuit) {
                    // La división puede ser número o string
                    const division = registro.División || registro.division || registro.Division || '';
                    const divisionStr = String(division).trim();
                    if (divisionStr) {
                        // Si tiene formato "1 001", tomar solo el primer número
                        const divisionClean = divisionStr.split(' ')[0];
                        console.log(`✅ División encontrada: ${divisionClean} (original: ${divisionStr})`);
                        return { success: true, division: divisionClean };
                    }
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
const invoice = $input.item.json || $json;

console.log('='.repeat(80));
console.log('🔍 NODO 10: Mapear División');
console.log('='.repeat(80));
console.log(`📋 Factura ID: ${invoice.id || invoice.number || 'N/A'}`);
console.log(`📋 CUIT Cliente: ${invoice.client_tax_id || 'N/A'}`);
console.log(`📋 Style Division: ${invoice.extras?.style || 'N/A'}`);
console.log('='.repeat(80));

// Validar CUIT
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

// Usar el JSON hardcodeado directamente
console.log(`📊 Usando ${DIVISION_POR_CUIT.length} divisiones hardcodeadas`);

// Mapear la división
const styleDivisionRaw = invoice.extras?.style;
const divisionResult = mapClientToDivision(
    invoice.client_tax_id,
    styleDivisionRaw,
    DIVISION_POR_CUIT
);

console.log(`🔍 Resultado del mapeo:`);
console.log(`   - Success: ${divisionResult.success}`);
if (divisionResult.success) {
    console.log(`   - División: ${divisionResult.division}`);
} else {
    console.log(`   - Error: ${divisionResult.error}`);
}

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

console.log('='.repeat(80));
console.log('✅ División mapeada exitosamente');
console.log(`   - División: ${divisionResult.division}`);
console.log('='.repeat(80));

return {
    json: {
        ...invoice,
        __division: divisionResult.division
    }
};



