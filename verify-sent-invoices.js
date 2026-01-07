const axios = require('axios');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { loadSentInvoices, saveSentInvoices, updateXtractInvoiceWithError } = require('./test-single-invoice');

// Archivo para guardar los IDs de envío
const SENT_INVOICES_FILE = path.join(__dirname, 'sent-invoices.json');

/**
 * Actualizar Xtract con estado "Ingresado" y ID de IMAC
 */
async function updateXtractWithIngresadoStatus(xtractId, imacId, message = "Caso no contemplado") {
    try {
        console.log(`📤 Actualizando Xtract ID ${xtractId} con estado "Ingresado" (IMAC ID: ${imacId})...`);
        
        const updateData = {
            accounted: "completed",
            message: `Factura ingresada en IMAC con ID: ${imacId}`,
            integration_response: {
                message: `Factura ingresada en IMAC con ID: ${imacId}`
            }
        };
        
        const response = await axios.put(
            `${config.sourceApi.url}/${xtractId}`,
            updateData,
            {
                headers: {
                    'Authorization': `Bearer ${config.sourceApi.token}`,
                    'Content-Type': 'application/json'
                },
                timeout: config.request.timeout
            }
        );
        
        console.log(`✅ Xtract actualizado exitosamente para ID ${xtractId}`);
        return {
            success: true,
            data: response.data,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.error(`❌ Error actualizando Xtract ID ${xtractId}:`, error.message);
        
        // Log más detalles del error para debugging
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
            console.error(`   Status Text: ${error.response.statusText}`);
            console.error(`   Response Data:`, error.response.data);
        } else if (error.request) {
            console.error(`   Request made but no response received`);
        } else {
            console.error(`   Error setting up request:`, error.message);
        }
        
        return {
            success: false,
            error: error.message,
            status: error.response?.status,
            statusText: error.response?.statusText,
            responseData: error.response?.data,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Verificar el estado de una factura específica en IMAC
 */
async function verifyInvoiceStatus(imacId) {
    try {
        console.log(`🔍 Verificando estado de factura IMAC ID: ${imacId}...`);
        
        // Endpoint para verificar estado usando el formato correcto
        const verifyEndpoint = `${config.targetApi.baseUrl || 'http://app.brandteam.com.ar:9190'}/api/requests/chequearimac/${imacId}.json?token=${config.targetApi.token}`;
        
        const response = await axios.get(verifyEndpoint, {
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: config.request.timeout
        });
        
        // Extraer el estado del resultado
        let status = 'UNKNOWN';
        let message = null;
        if (response.data?.resultado && response.data.resultado.length > 0) {
            const result = response.data.resultado[0];
            status = result.estado || 'UNKNOWN';
            message = result[''] || null; // El campo vacío que contiene el mensaje
        }
        
        return {
            success: true,
            status: status,
            message: message,
            data: response.data,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.error(`❌ Error verificando factura ${imacId}:`, error.message);
        return {
            success: false,
            error: error.message,
            timestamp: new Date().toISOString()
        };
    }
}

/**
 * Verificar facturas hasta que estén procesadas
 */
async function verifyUntilProcessed(maxAttempts = 10, delaySeconds = 30) {
    console.log(`🔄 Verificando facturas hasta que estén procesadas (máximo ${maxAttempts} intentos, cada ${delaySeconds}s)...\n`);
    
    const sentInvoices = loadSentInvoices();
    
    if (sentInvoices.length === 0) {
        console.log('📭 No hay facturas enviadas para verificar.');
        return;
    }
    
    // Filtrar solo las que no están procesadas
    const pendingInvoices = sentInvoices.filter(invoice => 
        invoice.imacId !== 'ERROR' && 
        invoice.imacId !== 'N/A' &&
        invoice.currentStatus !== 'procesado' &&
        invoice.currentStatus !== 'Procesado'
    );
    
    if (pendingInvoices.length === 0) {
        console.log('✅ Todas las facturas ya están procesadas.');
        return;
    }
    
    console.log(`📊 Facturas pendientes de procesamiento: ${pendingInvoices.length}\n`);
    
    let attempt = 1;
    let allProcessed = false;
    
    while (attempt <= maxAttempts && !allProcessed) {
        console.log(`\n🔄 Intento ${attempt}/${maxAttempts}...`);
        
        const updatedInvoices = [];
        let processedCount = 0;
        
        for (const invoice of pendingInvoices) {
            console.log(`\n🔍 Verificando Xtract ID: ${invoice.xtractId} (IMAC ID: ${invoice.imacId})`);
            
            const verification = await verifyInvoiceStatus(invoice.imacId);
            
            if (verification.success) {
                console.log(`📊 Estado actual: ${verification.status}`);
                
                // Actualizar la entrada
                const updatedInvoice = {
                    ...invoice,
                    lastVerified: verification.timestamp,
                    currentStatus: verification.status
                };
                
                // Si el estado es "Ingresado", actualizar Xtract
                if (verification.status === 'Ingresado') {
                    console.log(`📤 Estado "Ingresado" detectado - actualizando Xtract...`);
                    const xtractUpdate = await updateXtractWithIngresadoStatus(
                        invoice.xtractId, 
                        invoice.imacId
                    );
                    
                    if (xtractUpdate.success) {
                        console.log(`✅ Xtract actualizado exitosamente`);
                        updatedInvoice.xtractUpdated = true;
                        updatedInvoice.xtractUpdateTimestamp = xtractUpdate.timestamp;
                    } else {
                        console.log(`❌ Error actualizando Xtract: ${xtractUpdate.error}`);
                        updatedInvoice.xtractUpdateError = xtractUpdate.error;
                    }
                }
                
                updatedInvoices.push(updatedInvoice);
                
                if (verification.status.toLowerCase() === 'procesado') {
                    processedCount++;
                    console.log(`✅ ¡Procesada!`);
                } else if (verification.status === 'No procesado') {
                    console.log(`⏳ En cola de procesamiento...`);
                } else if (verification.status === 'Ingresado') {
                    console.log(`📤 Estado "Ingresado" - Xtract actualizado`);
                } else {
                    console.log(`⏳ Estado: ${verification.status}`);
                }
            } else {
                console.log(`❌ Error: ${verification.error}`);
                updatedInvoices.push(invoice);
            }
            
            // Pausa entre verificaciones
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        
        // Actualizar el archivo JSON
        const allInvoices = loadSentInvoices();
        const finalInvoices = allInvoices.map(invoice => {
            const updated = updatedInvoices.find(u => u.xtractId === invoice.xtractId);
            return updated || invoice;
        });
        
        saveSentInvoices(finalInvoices);
        
        console.log(`\n📊 Resumen del intento ${attempt}:`);
        console.log(`   ✅ Procesadas: ${processedCount}`);
        console.log(`   ⏳ Pendientes: ${pendingInvoices.length - processedCount}`);
        
        // Verificar si todas están procesadas
        const stillPending = finalInvoices.filter(invoice => 
            invoice.imacId !== 'ERROR' && 
            invoice.imacId !== 'N/A' &&
            invoice.currentStatus !== 'procesado' &&
            invoice.currentStatus !== 'Procesado'
        );
        
        if (stillPending.length === 0) {
            allProcessed = true;
            console.log('\n🎉 ¡Todas las facturas han sido procesadas!');
        } else {
            console.log(`\n⏳ ${stillPending.length} facturas aún pendientes. Esperando ${delaySeconds} segundos...`);
            await new Promise(resolve => setTimeout(resolve, delaySeconds * 1000));
        }
        
        attempt++;
    }
    
    if (!allProcessed) {
        console.log(`\n⚠️  Se alcanzó el máximo de intentos (${maxAttempts}). Algunas facturas pueden seguir pendientes.`);
    }
}

/**
 * Verificar el estado de todas las facturas enviadas
 */
async function verifyAllSentInvoices() {
    console.log('🔍 Verificando estado de todas las facturas enviadas...\n');
    
    const sentInvoices = loadSentInvoices();
    
    if (sentInvoices.length === 0) {
        console.log('📭 No hay facturas enviadas para verificar.');
        return;
    }
    
    console.log(`📊 Total de facturas a verificar: ${sentInvoices.length}\n`);
    
    const updatedInvoices = [];
    let successCount = 0;
    let errorCount = 0;
    
    for (const invoice of sentInvoices) {
        console.log(`\n🔄 Procesando Xtract ID: ${invoice.xtractId} (IMAC ID: ${invoice.imacId})`);
        
        if (invoice.imacId === 'ERROR' || invoice.imacId === 'N/A') {
            console.log('⏭️  Saltando factura con error o ID inválido');
            updatedInvoices.push(invoice);
            continue;
        }
        
        const verification = await verifyInvoiceStatus(invoice.imacId);
        
        if (verification.success) {
            console.log(`✅ Estado actual: ${verification.status}`);
            successCount++;
            
            // Actualizar la entrada con el nuevo estado
            const updatedInvoice = {
                ...invoice,
                lastVerified: verification.timestamp,
                currentStatus: verification.status
            };
            
            // Si el estado es "Ingresado", actualizar Xtract
            if (verification.status === 'Ingresado') {
                console.log(`📤 Estado "Ingresado" detectado - actualizando Xtract...`);
                const xtractUpdate = await updateXtractWithIngresadoStatus(
                    invoice.xtractId, 
                    invoice.imacId
                );
                
                if (xtractUpdate.success) {
                    console.log(`✅ Xtract actualizado exitosamente`);
                    updatedInvoice.xtractUpdated = true;
                    updatedInvoice.xtractUpdateTimestamp = xtractUpdate.timestamp;
                } else {
                    console.log(`❌ Error actualizando Xtract: ${xtractUpdate.error}`);
                    updatedInvoice.xtractUpdateError = xtractUpdate.error;
                }
            }
            
            updatedInvoices.push(updatedInvoice);
        } else {
            console.log(`❌ Error en verificación: ${verification.error}`);
            errorCount++;
            
            // Mantener la entrada original pero marcar el error
            updatedInvoices.push({
                ...invoice,
                lastVerified: verification.timestamp,
                currentStatus: 'ERROR_VERIFICATION'
            });
        }
        
        // Pequeña pausa entre verificaciones para no sobrecargar el servidor
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    // Guardar los resultados actualizados
    saveSentInvoices(updatedInvoices);
    
    console.log('\n📊 Resumen de verificación:');
    console.log(`   ✅ Exitosas: ${successCount}`);
    console.log(`   ❌ Errores: ${errorCount}`);
    console.log(`   📝 Total procesadas: ${sentInvoices.length}`);
}

/**
 * Mostrar estadísticas de las facturas enviadas
 */
function showSentInvoicesStats() {
    const sentInvoices = loadSentInvoices();
    
    if (sentInvoices.length === 0) {
        console.log('📭 No hay facturas enviadas.');
        return;
    }
    
    console.log('📊 Estadísticas de facturas enviadas:');
    console.log('=' .repeat(50));
    
    const stats = {
        total: sentInvoices.length,
        byStatus: {},
        byDate: {},
        errors: 0
    };
    
    sentInvoices.forEach(invoice => {
        // Contar por estado
        const status = invoice.status || 'UNKNOWN';
        stats.byStatus[status] = (stats.byStatus[status] || 0) + 1;
        
        // Contar por fecha
        const date = new Date(invoice.timestamp).toDateString();
        stats.byDate[date] = (stats.byDate[date] || 0) + 1;
        
        // Contar errores
        if (invoice.imacId === 'ERROR' || invoice.status === 'FAILED') {
            stats.errors++;
        }
    });
    
    console.log(`📈 Total de facturas: ${stats.total}`);
    console.log(`❌ Con errores: ${stats.errors}`);
    console.log(`✅ Exitosas: ${stats.total - stats.errors}`);
    
    console.log('\n📊 Por estado:');
    Object.entries(stats.byStatus).forEach(([status, count]) => {
        console.log(`   ${status}: ${count}`);
    });
    
    console.log('\n📅 Por fecha:');
    Object.entries(stats.byDate).forEach(([date, count]) => {
        console.log(`   ${date}: ${count}`);
    });
    
    console.log('\n📋 Últimas 5 facturas:');
    sentInvoices
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, 5)
        .forEach(invoice => {
            console.log(`   ${invoice.xtractId} → ${invoice.imacId} (${invoice.status}) - ${new Date(invoice.timestamp).toLocaleString()}`);
        });
}

/**
 * Mostrar detalles de una factura específica
 */
function showInvoiceDetails(xtractId) {
    const sentInvoices = loadSentInvoices();
    const invoice = sentInvoices.find(inv => inv.xtractId === xtractId);
    
    if (!invoice) {
        console.log(`❌ No se encontró factura con Xtract ID: ${xtractId}`);
        return;
    }
    
    console.log(`📋 Detalles de factura Xtract ID: ${xtractId}`);
    console.log('=' .repeat(50));
    console.log(`🆔 IMAC ID: ${invoice.imacId}`);
    console.log(`📊 Estado: ${invoice.status}`);
    console.log(`⏰ Enviada: ${new Date(invoice.timestamp).toLocaleString()}`);
    
    if (invoice.lastVerified) {
        console.log(`🔍 Última verificación: ${new Date(invoice.lastVerified).toLocaleString()}`);
    }
    
    if (invoice.currentStatus) {
        console.log(`📈 Estado actual: ${invoice.currentStatus}`);
    }
    
    if (invoice.currentStatus === 'ERROR_VERIFICATION') {
        console.log(`❌ Error en verificación`);
    }
}

// Ejecutar según los parámetros
if (require.main === module) {
    const args = process.argv.slice(2);
    const command = args[0];
    
    switch (command) {
        case 'verify':
        case 'check':
            verifyAllSentInvoices();
            break;
            
        case 'process':
        case 'wait':
            const maxAttempts = parseInt(args[1]) || 10;
            const delaySeconds = parseInt(args[2]) || 30;
            verifyUntilProcessed(maxAttempts, delaySeconds);
            break;
            
        case 'stats':
        case 'status':
            showSentInvoicesStats();
            break;
            
        case 'details':
            const xtractId = args[1];
            if (!xtractId) {
                console.log('❌ Debes especificar un Xtract ID para ver detalles');
                console.log('Uso: node verify-sent-invoices.js details <xtract-id>');
            } else {
                showInvoiceDetails(xtractId);
            }
            break;
            
        default:
            console.log('🔍 Script de verificación de facturas enviadas');
            console.log('\nComandos disponibles:');
            console.log('  verify, check  - Verificar estado de todas las facturas');
            console.log('  process, wait  - Verificar hasta que estén procesadas');
            console.log('  stats, status - Mostrar estadísticas');
            console.log('  details <id>  - Mostrar detalles de una factura específica');
            console.log('\nEjemplos:');
            console.log('  node verify-sent-invoices.js verify');
            console.log('  node verify-sent-invoices.js process');
            console.log('  node verify-sent-invoices.js process 5 60  # 5 intentos, cada 60s');
            console.log('  node verify-sent-invoices.js stats');
            console.log('  node verify-sent-invoices.js details 11358678');
    }
}

module.exports = {
    updateXtractWithIngresadoStatus,
    verifyInvoiceStatus,
    verifyAllSentInvoices,
    verifyUntilProcessed,
    showSentInvoicesStats,
    showInvoiceDetails
};
