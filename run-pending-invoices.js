/**
 * Script para ejecutar el procesamiento de facturas pendientes desde Xtract a IMAC
 * 
 * Ejecutar con: node run-pending-invoices.js
 */

const { extractTransformAndSend, mapInvoices } = require('./index');
const config = require('./config');
const fs = require('fs');
const path = require('path');

// Archivo para guardar los IDs de envío
const SENT_INVOICES_FILE = path.join(__dirname, 'sent-invoices.json');

/**
 * Cargar IDs de facturas enviadas desde el archivo JSON
 */
function loadSentInvoices() {
    try {
        if (fs.existsSync(SENT_INVOICES_FILE)) {
            const data = fs.readFileSync(SENT_INVOICES_FILE, 'utf8');
            if (!data.trim()) {
                return [];
            }
            const parsed = JSON.parse(data);
            return Array.isArray(parsed) ? parsed : [];
        }
    } catch (error) {
        console.warn('⚠️  Error cargando archivo de facturas enviadas:', error.message);
    }
    return [];
}

/**
 * Guardar IDs de facturas enviadas en el archivo JSON
 */
function saveSentInvoices(sentInvoices) {
    try {
        fs.writeFileSync(SENT_INVOICES_FILE, JSON.stringify(sentInvoices, null, 2));
        console.log(`💾 ${sentInvoices.length} factura(s) guardada(s) en: ${SENT_INVOICES_FILE}`);
    } catch (error) {
        console.error('❌ Error guardando IDs:', error.message);
    }
}

/**
 * Mapear estado de respuesta de IMAC a estado descriptivo
 */
function mapImacStatus(response) {
    if (!response) return 'ERROR_ENVIO';
    if (response.response?.data?.status) return response.response.data.status;
    if (response.response?.status) return response.response.status;
    if (response.status) return response.status;
    return 'ENVIADO';
}

/**
 * Agregar una factura enviada al archivo JSON
 */
function addSentInvoice(xtractId, imacId, status, response) {
    const sentInvoices = loadSentInvoices();
    
    const mappedStatus = status === 'FAILED' ? 'ERROR_ENVIO' : mapImacStatus(response);
    
    const newEntry = {
        xtractId,
        imacId: imacId || 'ERROR',
        status: mappedStatus,
        timestamp: new Date().toISOString(),
        lastVerified: null,
        currentStatus: null
    };
    
    // Verificar si ya existe y actualizar o agregar
    const existingIndex = sentInvoices.findIndex(entry => entry.xtractId === xtractId);
    if (existingIndex >= 0) {
        // Preservar datos de verificación existentes
        const existing = sentInvoices[existingIndex];
        newEntry.lastVerified = existing.lastVerified;
        newEntry.currentStatus = existing.currentStatus;
        sentInvoices[existingIndex] = newEntry;
    } else {
        sentInvoices.push(newEntry);
    }
    
    saveSentInvoices(sentInvoices);
    return newEntry;
}

async function procesarFacturasPendientes() {
    console.log('🚀 Iniciando procesamiento de facturas pendientes...\n');
    
    // Endpoint de Xtract con filtros para facturas pendientes y aprobadas
    const sourceEndpoint = 'https://api.xtract.app/api/v1/invoices?accounted=pending&approval_status=approved';
    
    // Endpoint de IMAC
    const targetEndpoint = `${config.targetApi.url}?token=${config.targetApi.token}`;
    
    console.log('📋 Configuración:');
    console.log(`   - Origen: ${sourceEndpoint}`);
    console.log(`   - Destino: ${config.targetApi.url}`);
    console.log(`   - Token completo: ${config.targetApi.token}`);
    console.log(`   - URL completa con token: ${targetEndpoint}`);
    console.log('');
    
    try {
        const resultado = await extractTransformAndSend(
            sourceEndpoint,
            targetEndpoint,
            mapInvoices,
            {
                timeout: config.request.timeout
            }
        );
        
        console.log('\n' + '='.repeat(80));
        console.log('📊 RESULTADO FINAL:');
        console.log('='.repeat(80));
        console.log(`✅ Total procesadas: ${resultado.summary?.total || 0}`);
        console.log(`✅ Exitosas: ${resultado.summary?.successful || 0}`);
        console.log(`❌ Fallidas: ${resultado.summary?.failed || 0}`);
        console.log('='.repeat(80));
        
        // Mostrar detalles de facturas enviadas y guardar en JSON
        if (resultado.sentResults && resultado.sentResults.length > 0) {
            console.log('\n📋 Detalles de facturas procesadas:');
            let savedCount = 0;
            
            resultado.sentResults.forEach((result, index) => {
                console.log(`\n${index + 1}. Factura: ${result.invoice || 'N/A'}`);
                console.log(`   - Xtract ID: ${result.xtractId || 'N/A'}`);
                console.log(`   - IMAC ID: ${result.imacId || 'N/A'}`);
                console.log(`   - Estado: ${result.success ? '✅ Exitoso' : '❌ Error'}`);
                if (result.error) {
                    console.log(`   - Error: ${result.error}`);
                }
                
                // Guardar en JSON solo las facturas enviadas exitosamente
                if (result.success && result.xtractId && result.imacId) {
                    addSentInvoice(
                        result.xtractId,
                        result.imacId,
                        'SUCCESS',
                        result.response
                    );
                    savedCount++;
                }
            });
            
            if (savedCount > 0) {
                console.log(`\n💾 ${savedCount} factura(s) exitosa(s) guardada(s) en sent-invoices.json`);
            }
        }
        
        return resultado;
        
    } catch (error) {
        console.error('\n❌ Error durante el procesamiento:');
        console.error(error.message);
        if (error.response) {
            console.error(`   Status: ${error.response.status}`);
            console.error(`   Data:`, error.response.data);
        }
        process.exit(1);
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    procesarFacturasPendientes()
        .then(() => {
            console.log('\n✅ Proceso completado');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { procesarFacturasPendientes };

