// ============================================================================
// NODO 16.5: ACTUALIZAR XTRACT CON ESTADO in_progress (Después de envío exitoso)
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

const axios = require('axios');

// Obtener los datos del input
const item = $input.item.json;

console.log('='.repeat(80));
console.log('🔄 NODO 16.5: Actualizar Xtract con Estado in_progress');
console.log('='.repeat(80));
console.log(`📋 Xtract ID: ${item.xtractId || 'N/A'}`);
console.log(`📋 IMAC ID: ${item.imacId || 'N/A'}`);
console.log(`📋 Status: ${item.status || 'N/A'}`);
console.log('='.repeat(80));

// Validar que tenemos los datos necesarios
if (!item.xtractId || !item.imacId || item.status !== 'sent') {
    const reason = !item.xtractId ? 'No hay Xtract ID' : 
                   !item.imacId ? 'No hay IMAC ID' : 
                   'El envío no fue exitoso';
    console.warn(`⚠️  Saltando actualización de Xtract: ${reason}`);
    return {
        json: {
            ...item,
            xtractUpdated: false,
            xtractUpdateError: reason
        }
    };
}

try {
    const updateData = {
        accounted: "in_progress",
        integration_response: {
            imac_id: item.imacId,
            status: "sent",
            message: `Factura enviada exitosamente a IMAC con ID: ${item.imacId}`
        }
    };

    const xtractUrl = `${$env.XTRACT_API_URL || 'https://api.xtract.app/api/v1/invoices'}/${item.xtractId}`;
    const token = $env.XTRACT_API_TOKEN;

    if (!token) {
        console.error('❌ ERROR: XTRACT_API_TOKEN no configurado en variables de entorno');
        return {
            json: {
                ...item,
                xtractUpdated: false,
                xtractUpdateError: 'XTRACT_API_TOKEN no configurado'
            }
        };
    }

    console.log(`📤 Actualizando Xtract...`);
    console.log(`   URL: ${xtractUrl}`);
    console.log(`   Body:`, JSON.stringify(updateData, null, 2));

    const response = await axios.put(xtractUrl, updateData, {
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        timeout: 30000
    });

    const isSuccess = response.status === 200 || response.status === 201;

    if (isSuccess) {
        console.log(`✅ Xtract actualizado exitosamente`);
        console.log(`   - Estado HTTP: ${response.status}`);
        console.log(`   - Nuevo estado: in_progress`);
        console.log(`   - IMAC ID guardado: ${item.imacId}`);
    } else {
        console.warn(`⚠️  Xtract actualizado con estado inesperado: ${response.status}`);
    }

    console.log('='.repeat(80));

    return {
        json: {
            ...item,
            xtractUpdated: isSuccess,
            xtractUpdateStatus: response.status,
            xtractUpdateResponse: response.data,
            xtractUpdateTimestamp: new Date().toISOString()
        }
    };

} catch (error) {
    const errorMessage = error.response?.data?.message || error.message || 'Error desconocido';
    const statusCode = error.response?.status;

    console.error(`\n❌ Error actualizando Xtract:`);
    console.error(`   - Error: ${errorMessage}`);
    if (statusCode) {
        console.error(`   - Estado HTTP: ${statusCode}`);
    }
    if (error.response?.data) {
        console.error(`   - Detalles: ${JSON.stringify(error.response.data).substring(0, 300)}`);
    }
    console.log('='.repeat(80));

    return {
        json: {
            ...item,
            xtractUpdated: false,
            xtractUpdateError: errorMessage,
            xtractUpdateStatus: statusCode
        }
    };
}



