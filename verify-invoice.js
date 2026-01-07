/**
 * Comando para verificar el estado de una factura por ID de Xtract e IMAC
 * 
 * Uso:
 *   node verify-invoice.js <XTRACT_ID> <IMAC_ID>
 * 
 * Ejemplo:
 *   node verify-invoice.js 11697369 189860
 */

const axios = require('axios');
const config = require('./config');

/**
 * Verificar el estado de una factura en IMAC
 */
async function verifyImacStatus(imacId) {
    try {
        console.log(`🔍 Verificando estado en IMAC (ID: ${imacId})...`);
        
        const verifyEndpoint = `${config.targetApi.baseUrl}/api/requests/chequearimac/${imacId}.json?token=${config.targetApi.token}`;
        
        const response = await axios.get(verifyEndpoint, {
            headers: {
                'Content-Type': 'application/json'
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
        
        return {
            success: true,
            status: status,
            message: message,
            data: response.data,
            details: details
        };
        
    } catch (error) {
        console.error(`❌ Error verificando IMAC ID ${imacId}:`, error.message);
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
            console.error(`   Data:`, JSON.stringify(error.response.data, null, 2));
        }
        return {
            success: false,
            error: error.message,
            status: error.response?.status
        };
    }
}

/**
 * Obtener información de una factura desde Xtract
 */
async function getXtractInvoice(xtractId) {
    try {
        console.log(`🔍 Obteniendo información de Xtract (ID: ${xtractId})...`);
        
        const response = await axios.get(
            `${config.xtractApi.url}/${xtractId}`,
            {
                headers: {
                    'Authorization': `Bearer ${config.xtractApi.token}`,
                    'Content-Type': 'application/json'
                },
                timeout: config.request.timeout
            }
        );
        
        return {
            success: true,
            data: response.data
        };
        
    } catch (error) {
        console.error(`❌ Error obteniendo factura ${xtractId} de Xtract:`, error.message);
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
        }
        return {
            success: false,
            error: error.message,
            status: error.response?.status
        };
    }
}

/**
 * Actualizar estado de factura en Xtract
 */
async function updateXtractStatus(xtractId, imacId, imacStatus, message = null) {
    try {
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
        
        return {
            success: true,
            status: response.status,
            xtractStatus: accountedStatus,
            data: response.data
        };
        
    } catch (error) {
        console.error(`❌ Error actualizando Xtract:`, error.message);
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
            console.error(`   Data:`, JSON.stringify(error.response.data, null, 2));
        }
        return {
            success: false,
            error: error.message,
            status: error.response?.status
        };
    }
}

/**
 * Función principal
 */
async function verifyInvoice(xtractId, imacId) {
    console.log('='.repeat(80));
    console.log('🔍 VERIFICACIÓN DE FACTURA');
    console.log('='.repeat(80));
    console.log(`📋 IDs:`);
    console.log(`   - Xtract ID: ${xtractId}`);
    console.log(`   - IMAC ID: ${imacId}`);
    console.log('');
    
    // 1. Obtener información de Xtract
    const xtractInfo = await getXtractInvoice(xtractId);
    
    if (xtractInfo.success) {
        console.log('\n' + '='.repeat(80));
        console.log('📊 INFORMACIÓN DE XTRACT:');
        console.log('='.repeat(80));
        console.log(`   - Número: ${xtractInfo.data.number || 'N/A'}`);
        console.log(`   - Estado actual: ${xtractInfo.data.accounted || 'N/A'}`);
        console.log(`   - Proveedor: ${xtractInfo.data.provider_business_name || 'N/A'}`);
        console.log(`   - Total: $${xtractInfo.data.total_amount || 'N/A'}`);
        if (xtractInfo.data.integration_response?.imac_id) {
            console.log(`   - IMAC ID registrado: ${xtractInfo.data.integration_response.imac_id}`);
        }
    } else {
        console.log('\n❌ No se pudo obtener información de Xtract');
    }
    
    // 2. Verificar estado en IMAC
    const imacStatus = await verifyImacStatus(imacId);
    
    if (imacStatus.success) {
        console.log('\n' + '='.repeat(80));
        console.log('📊 ESTADO EN IMAC:');
        console.log('='.repeat(80));
        console.log(`   - Estado: ${imacStatus.status}`);
        if (imacStatus.message) {
            console.log(`   - Mensaje: ${imacStatus.message}`);
        }
        
        // 3. Comparar y actualizar si es necesario
        if (xtractInfo.success) {
            const currentXtractStatus = xtractInfo.data.accounted;
            const imacStatusLower = imacStatus.status.toLowerCase();
            
            let shouldUpdate = false;
            let newStatus = currentXtractStatus;
            
            if (imacStatusLower === 'ingresado' && currentXtractStatus !== 'completed') {
                shouldUpdate = true;
                newStatus = 'completed';
            } else if ((imacStatusLower === 'error' || imacStatusLower === 'rechazado') && currentXtractStatus !== 'with_errors') {
                shouldUpdate = true;
                newStatus = 'with_errors';
            }
            
            if (shouldUpdate) {
                console.log('\n' + '='.repeat(80));
                console.log('🔄 ACTUALIZANDO XTRACT:');
                console.log('='.repeat(80));
                console.log(`   - Estado actual en Xtract: ${currentXtractStatus}`);
                console.log(`   - Estado en IMAC: ${imacStatus.status}`);
                console.log(`   - Nuevo estado en Xtract: ${newStatus}`);
                console.log('');
                
                const updateResult = await updateXtractStatus(
                    xtractId,
                    imacId,
                    imacStatus.status,
                    imacStatus.message
                );
                
                if (updateResult.success) {
                    console.log('✅ Xtract actualizado exitosamente');
                    console.log(`   - Nuevo estado: ${updateResult.xtractStatus}`);
                } else {
                    console.log('❌ Error actualizando Xtract');
                    console.log(`   - Error: ${updateResult.error}`);
                }
            } else {
                console.log('\n✅ El estado en Xtract ya está actualizado');
                console.log(`   - Estado Xtract: ${currentXtractStatus}`);
                console.log(`   - Estado IMAC: ${imacStatus.status}`);
            }
        }
    } else {
        console.log('\n❌ No se pudo verificar el estado en IMAC');
    }
    
    console.log('\n' + '='.repeat(80));
}

// Ejecutar si se llama directamente
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.length < 2) {
        console.error('❌ Error: Debes proporcionar ambos IDs');
        console.log('\nUso:');
        console.log('  node verify-invoice.js <XTRACT_ID> <IMAC_ID>');
        console.log('\nEjemplo:');
        console.log('  node verify-invoice.js 11697369 189860');
        process.exit(1);
    }
    
    const xtractId = args[0];
    const imacId = args[1];
    
    verifyInvoice(xtractId, imacId)
        .then(() => {
            console.log('\n✅ Verificación completada');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { verifyInvoice, verifyImacStatus, getXtractInvoice, updateXtractStatus };




