// ============================================================================
// NODO 10: MAPEAR DIVISIÓN - VERSIÓN CORREGIDA
// ============================================================================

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
    console.log(`📊 Total de registros en DataTable: ${divisionPorCuit?.length || 0}`);
    
    if (divisionPorCuit && Array.isArray(divisionPorCuit)) {
        for (const registro of divisionPorCuit) {
            const registroCuit = registro.CUIT || registro.cuit || '';
            if (registroCuit && registroCuit !== '-' && registroCuit !== 'null' && registroCuit !== 'Null') {
                const normalizedRegistroCuit = String(registroCuit).replace(/[-\s]/g, '');
                if (normalizedCuit === normalizedRegistroCuit) {
                    // La columna se llama "# Division" (con # y espacio), probar diferentes nombres
                    const division = registro['# Division'] || registro['#Division'] || registro.División || registro.division || registro.Division || '';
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

// Obtener divisiones desde el nodo DataTable
// IMPORTANTE: Intentar diferentes formas de obtener los datos
let divisionesData = [];
const nodeNames = ['division_por_cuit1', 'Obtener Divisiones', 'Divisiones por CUIT', 'division_por_cuit'];

console.log('🔍 Intentando obtener datos del DataTable...');

// Método 1: Intentar con .all() desde diferentes nombres de nodos
for (const nodeName of nodeNames) {
    try {
        const data = $(nodeName).all();
        if (data && data.length > 0) {
            divisionesData = data;
            console.log(`✅ Datos obtenidos del nodo: "${nodeName}" (método .all())`);
            console.log(`📊 Total de registros: ${divisionesData.length}`);
            break;
        }
    } catch (error) {
        console.log(`⚠️  No se encontró nodo con .all(): "${nodeName}"`);
    }
}

// Método 2: Si no funcionó, intentar con .first() y luego buscar todos los items
if (divisionesData.length === 0) {
    for (const nodeName of nodeNames) {
        try {
            const firstItem = $(nodeName).first();
            if (firstItem && firstItem.json) {
                // Si hay un primer item, intentar obtener todos
                try {
                    divisionesData = $(nodeName).all();
                    if (divisionesData && divisionesData.length > 0) {
                        console.log(`✅ Datos obtenidos del nodo: "${nodeName}" (método .all() después de .first())`);
                        console.log(`📊 Total de registros: ${divisionesData.length}`);
                        break;
                    }
                } catch (e) {
                    // Si .all() falla, intentar obtener desde el input directamente
                    // Esto puede pasar si el DataTable está en el mismo flujo
                    try {
                        const inputData = $input.all();
                        if (inputData && inputData.length > 0) {
                            // Verificar si los items vienen del DataTable
                            const fromDataTable = inputData.filter(item => 
                                item.json && (item.json.CUIT || item.json['# Division'])
                            );
                            if (fromDataTable.length > 0) {
                                divisionesData = fromDataTable;
                                console.log(`✅ Datos obtenidos desde input (DataTable items)`);
                                console.log(`📊 Total de registros: ${divisionesData.length}`);
                                break;
                            }
                        }
                    } catch (e2) {
                        console.log(`⚠️  No se pudo obtener desde input`);
                    }
                }
            }
        } catch (error) {
            console.log(`⚠️  No se encontró nodo con .first(): "${nodeName}"`);
        }
    }
}

// Método 3: Si aún no hay datos, verificar si el invoice tiene los datos del DataTable
// (puede pasar si el DataTable está conectado directamente)
if (divisionesData.length === 0) {
    console.log('⚠️  Intentando método alternativo: verificar si los datos vienen en el invoice');
    // Esto no debería pasar normalmente, pero por si acaso
}

if (!divisionesData || divisionesData.length === 0) {
    console.error('❌ ERROR: No se pudieron obtener divisiones del DataTable');
    console.error('   Verificar que:');
    console.error('   1. El nodo DataTable esté conectado ANTES del nodo 10');
    console.error('   2. El nombre del nodo DataTable sea uno de: ' + nodeNames.join(', '));
    console.error('   3. El DataTable tenga datos');
    console.error('   4. El DataTable tenga la columna "# Division"');
    return {
        json: {
            ...invoice,
            __skipProcessing: true,
            __status: 'error',
            __errorType: 'datatable_error',
            __errorMessage: 'No se pudieron obtener divisiones del DataTable. Verificar que el nodo DataTable esté conectado antes del nodo 10.'
        }
    };
}

// Mapear los datos del DataTable - IMPORTANTE: La columna se llama "# Division"
const divisionPorCuit = divisionesData.map(item => {
    const json = item.json || item;
    const cuit = json.CUIT || json.cuit || '';
    // La columna se llama "# Division" (con # y espacio)
    const division = json['# Division'] || json['#Division'] || json.División || json.division || json.Division || '';
    
    return {
        CUIT: cuit,
        División: division,
        '# Division': division // También guardar con el nombre original
    };
}).filter(item => {
    // Filtrar items con CUIT válido (no null, no vacío, no '-')
    const cuit = item.CUIT || '';
    return cuit && cuit !== '-' && cuit !== 'null' && cuit !== 'Null' && cuit.trim() !== '';
});

console.log(`📊 Divisiones válidas (con CUIT): ${divisionPorCuit.length}`);
if (divisionPorCuit.length > 0) {
    console.log(`   Ejemplo: CUIT ${divisionPorCuit[0].CUIT} → División ${divisionPorCuit[0].División}`);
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

