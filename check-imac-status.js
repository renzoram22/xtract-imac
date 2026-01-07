/**
 * Script para verificar el estado de un IMAC ID y actualizar el estado en Xtract
 * 
 * Uso:
 *   node check-imac-status.js <IMAC_ID> [XTTRACT_ID]
 * 
 * Ejemplos:
 *   node check-imac-status.js 12345
 *   node check-imac-status.js 12345 11697190
 */

const axios = require('axios');
const config = require('./config');

/**
 * Verificar el estado de una factura en IMAC
 */
async function verifyImacStatus(imacId) {
    try {
        console.log(`🔍 Verificando estado de factura IMAC ID: ${imacId}...`);
        
        const verifyEndpoint = `${config.targetApi.baseUrl}/api/requests/chequearimac/${imacId}.json?token=${config.targetApi.token}`;
        
        const response = await axios.get(verifyEndpoint, {
            headers: {
                'Content-Type': 'application/json',
                'Cookie': `csrfToken=${config.targetApi.csrfToken}`
            },
            timeout: config.request.timeout
        });
        
        // Extraer el estado del resultado
        let status = 'UNKNOWN';
        let message = null;
        let details = null;
        
        if (response.data?.resultado && response.data.resultado.length > 0) {
            const result = response.data.resultado[0];
            status = result.estado || 'UNKNOWN';
            message = result[''] || result.mensaje || null;
            details = result;
        } else if (response.data?.estado) {
            status = response.data.estado;
            message = response.data.mensaje || null;
            details = response.data;
        }
        
        console.log(`✅ Estado obtenido: ${status}`);
        if (message) {
            console.log(`   Mensaje: ${message}`);
        }
        
        return {
            success: true,
            status: status,
            message: message,
            data: response.data,
            details: details,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.error(`❌ Error verificando factura ${imacId}:`, error.message);
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
            console.error(`   Data:`, JSON.stringify(error.response.data, null, 2));
        }
        return {
            success: false,
            error: error.message,
            status: error.response?.status,
            data: error.response?.data,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Actualizar estado de factura en Xtract
 */
async function updateXtractStatus(xtractId, imacId, imacStatus, message = null) {
    try {
        console.log(`\n📤 Actualizando factura ${xtractId} en Xtract...`);
        
        let accountedStatus = 'pending';
        let updateMessage = `Estado en IMAC: ${imacStatus}`;
        
        // Mapear estado de IMAC a estado de Xtract
        const statusLower = imacStatus.toLowerCase();
        
        if (statusLower === 'ingresado' || statusLower === 'procesado' || statusLower === 'completado') {
            accountedStatus = 'completed';
            updateMessage = `Factura ingresada en IMAC con ID: ${imacId}. Estado: ${imacStatus}`;
        } else if (statusLower === 'error' || statusLower === 'rechazado' || statusLower === 'fallido') {
            accountedStatus = 'with_errors';
            updateMessage = message || `Error en IMAC: ${imacStatus}`;
        } else if (statusLower === 'pendiente' || statusLower === 'en_proceso') {
            accountedStatus = 'pending';
            updateMessage = `Factura pendiente en IMAC. Estado: ${imacStatus}`;
        }
        
        const updateData = {
            accounted: accountedStatus,
            message: updateMessage,
            integration_response: {
                message: updateMessage,
                imac_id: imacId,
                imac_status: imacStatus
            }
        };
        
        console.log(`   - Estado Xtract: ${accountedStatus}`);
        console.log(`   - Mensaje: ${updateMessage}`);
        
        const response = await axios.put(
            `${config.xtractApi.url}/${xtractId}`,
            updateData,
            {
                headers: {
                    'Authorization': `Bearer ${config.xtractApi.token}`,
                    'Content-Type': 'application/json'
                },
                timeout: config.request.timeout
            }
        );
        
        console.log(`✅ Factura ${xtractId} actualizada en Xtract exitosamente`);
        return {
            success: true,
            status: response.status,
            data: response.data,
            xtractStatus: accountedStatus,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.error(`❌ Error actualizando factura ${xtractId} en Xtract:`, error.message);
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
            console.error(`   Data:`, JSON.stringify(error.response.data, null, 2));
        }
        return {
            success: false,
            error: error.message,
            status: error.response?.status,
            data: error.response?.data,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Función principal
 */
async function checkAndUpdateStatus(imacId, xtractId = null) {
    console.log('='.repeat(80));
    console.log('🔍 VERIFICACIÓN DE ESTADO IMAC Y ACTUALIZACIÓN EN XTRACT');
    console.log('='.repeat(80));
    console.log(`📋 Parámetros:`);
    console.log(`   - IMAC ID: ${imacId}`);
    if (xtractId) {
        console.log(`   - Xtract ID: ${xtractId}`);
    } else {
        console.log(`   - Xtract ID: No proporcionado (solo se verificará estado en IMAC)`);
    }
    console.log('');
    
    // 1. Verificar estado en IMAC
    const imacStatus = await verifyImacStatus(imacId);
    
    if (!imacStatus.success) {
        console.error('\n❌ No se pudo verificar el estado en IMAC');
        process.exit(1);
    }
    
    console.log('\n' + '='.repeat(80));
    console.log('📊 RESULTADO DE VERIFICACIÓN EN IMAC:');
    console.log('='.repeat(80));
    console.log(`   Estado: ${imacStatus.status}`);
    if (imacStatus.message) {
        console.log(`   Mensaje: ${imacStatus.message}`);
    }
    console.log(`   Timestamp: ${imacStatus.timestamp}`);
    
    if (imacStatus.details) {
        console.log('\n📋 Detalles completos:');
        console.log(JSON.stringify(imacStatus.details, null, 2));
    }
    
    // 2. Actualizar en Xtract si se proporcionó el ID
    if (xtractId) {
        console.log('\n' + '='.repeat(80));
        const xtractUpdate = await updateXtractStatus(
            xtractId,
            imacId,
            imacStatus.status,
            imacStatus.message
        );
        
        console.log('\n' + '='.repeat(80));
        console.log('📊 RESULTADO DE ACTUALIZACIÓN EN XTRACT:');
        console.log('='.repeat(80));
        if (xtractUpdate.success) {
            console.log(`   ✅ Actualización exitosa`);
            console.log(`   - Estado Xtract: ${xtractUpdate.xtractStatus}`);
            console.log(`   - Timestamp: ${xtractUpdate.timestamp}`);
        } else {
            console.log(`   ❌ Error en actualización`);
            console.log(`   - Error: ${xtractUpdate.error}`);
        }
    } else {
        console.log('\n💡 Nota: No se proporcionó Xtract ID, solo se verificó el estado en IMAC');
        console.log('   Para actualizar Xtract, ejecuta:');
        console.log(`   node check-imac-status.js ${imacId} <XTTRACT_ID>`);
    }
    
    console.log('\n' + '='.repeat(80));
    return {
        imacStatus,
        xtractUpdate: xtractId ? await updateXtractStatus(xtractId, imacId, imacStatus.status, imacStatus.message) : null
    };
}

// Ejecutar si se llama directamente
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.length === 0) {
        console.error('❌ Error: Debes proporcionar al menos el IMAC ID');
        console.log('\nUso:');
        console.log('  node check-imac-status.js <IMAC_ID> [XTTRACT_ID]');
        console.log('\nEjemplos:');
        console.log('  node check-imac-status.js 12345');
        console.log('  node check-imac-status.js 12345 11697190');
        process.exit(1);
    }
    
    const imacId = args[0];
    const xtractId = args[1] || null;
    
    checkAndUpdateStatus(imacId, xtractId)
        .then(() => {
            console.log('\n✅ Proceso completado');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { checkAndUpdateStatus, verifyImacStatus, updateXtractStatus };








