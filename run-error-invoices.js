/**
 * Script para reenviar facturas con errores desde Xtract a IMAC
 * 
 * Este script obtiene facturas que tienen errores (accounted=with_errors)
 * y las reenvía a IMAC para intentar procesarlas nuevamente.
 * 
 * Ejecutar con: node run-error-invoices.js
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
    
    // Si hay errores en la respuesta
    if (response.response?.errores && response.response.errores.length > 0) {
        return 'ERROR_VALIDACION';
    }
    
    // Si la respuesta indica éxito
    if (response.response?.estado) {
        const estado = response.response.estado.toLowerCase();
        if (estado.includes('procesado') || estado.includes('aceptado')) {
            return 'PROCESADO';
        } else if (estado.includes('pendiente')) {
            return 'PENDIENTE_VALIDACION';
        } else if (estado.includes('rechazado') || estado.includes('error')) {
            return 'RECHAZADO';
        }
    }
    
    // Si hay ID pero no hay estado claro
    if (response.response?.data?.id || response.id) {
        return 'PENDIENTE_VALIDACION';
    }
    
    return 'ESTADO_DESCONOCIDO';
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
        console.log(`🔄 Actualizando entrada existente para Xtract ID: ${xtractId}`);
    } else {
        sentInvoices.push(newEntry);
        console.log(`➕ Agregando nueva entrada para Xtract ID: ${xtractId}`);
    }
    
    saveSentInvoices(sentInvoices);
    return newEntry;
}

async function reenviarFacturasConErrores() {
    console.log('🔄 Iniciando reenvío de facturas con errores...\n');
    
    // Endpoint de Xtract para facturas aprobadas pero con errores
    const sourceEndpoint = 'https://api.xtract.app/api/v1/invoices?approval_status=approved&accounted=with_errors';
    
    // Endpoint de IMAC
    const targetEndpoint = `${config.targetApi.url}?token=${config.targetApi.token}`;
    
    console.log('📋 Configuración:');
    console.log(`   - Origen: ${sourceEndpoint}`);
    console.log(`   - Destino: ${config.targetApi.url}`);
    console.log(`   - Token completo: ${config.targetApi.token}`);
    console.log(`   - URL completa con token: ${config.targetApi.url}?token=${config.targetApi.token}`);
    console.log('');
    
    try {
        const resultado = await extractTransformAndSend(
            sourceEndpoint,
            targetEndpoint,
            mapInvoices,
            {
                // No pasar headers adicionales aquí, solo los necesarios para Xtract
                // Los headers de IMAC (Cookie con csrfToken) se agregan automáticamente en index.js
                headers: {
                    'Authorization': `Bearer ${config.sourceApi.token}`
                },
                timeout: config.request.timeout
            }
        );
        
        console.log('\n' + '='.repeat(80));
        console.log('📊 RESULTADO DEL REENVÍO:');
        console.log('='.repeat(80));
        console.log(`✅ Total procesadas: ${resultado.summary?.total || 0}`);
        console.log(`✅ Exitosas: ${resultado.summary?.successful || 0}`);
        console.log(`❌ Fallidas: ${resultado.summary?.failed || 0}`);
        console.log('='.repeat(80));
        
        // Mostrar detalles de facturas reenviadas y guardar en JSON
        if (resultado.sentResults && resultado.sentResults.length > 0) {
            console.log('\n📋 Detalles de facturas reenviadas:');
            let savedCount = 0;
            
            resultado.sentResults.forEach((result, index) => {
                console.log(`\n${index + 1}. Factura: ${result.invoice || 'N/A'}`);
                console.log(`   - Xtract ID: ${result.xtractId || 'N/A'}`);
                console.log(`   - IMAC ID: ${result.imacId || 'N/A'}`);
                console.log(`   - Estado: ${result.success ? '✅ Exitoso' : '❌ Error'}`);
                
                if (result.success) {
                    // Verificar si IMAC devolvió errores en la respuesta
                    const hasErrors = (result.response?.errores && result.response.errores.length > 0) ||
                                     (result.response?.response?.errores && result.response.response.errores.length > 0);
                    
                    if (hasErrors) {
                        console.log(`   ⚠️  IMAC devolvió errores de validación:`);
                        const errores = result.response?.errores || result.response?.response?.errores || [];
                        errores.forEach((err, i) => {
                            console.log(`      ${i + 1}. ${err}`);
                        });
                    } else {
                        console.log(`   ✅ Factura enviada correctamente a IMAC`);
                        if (result.imacId) {
                            console.log(`   📎 Adjunto: Se intentó subir (ver logs anteriores)`);
                            console.log(`   🔓 Habilitación: Se intentó habilitar (ver logs anteriores)`);
                        }
                    }
                    
                    // Guardar en JSON solo las facturas enviadas exitosamente (sin errores de validación)
                    if (!hasErrors && result.xtractId && result.imacId) {
                        addSentInvoice(
                            result.xtractId,
                            result.imacId,
                            'SUCCESS',
                            result.response
                        );
                        savedCount++;
                    }
                } else {
                    if (result.error) {
                        console.log(`   - Error: ${result.error}`);
                    }
                }
            });
            
            if (savedCount > 0) {
                console.log(`\n💾 ${savedCount} factura(s) exitosa(s) guardada(s) en sent-invoices.json`);
            }
        }
        
        // Mostrar facturas que no se pudieron procesar
        if (resultado.summary?.failed > 0) {
            console.log('\n⚠️  Facturas que no se pudieron reenviar:');
            console.log('   Revisa los logs anteriores para ver los detalles de cada error.');
        }
        
        return resultado;
        
    } catch (error) {
        console.error('\n❌ Error durante el reenvío:');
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
    reenviarFacturasConErrores()
        .then(() => {
            console.log('\n✅ Proceso de reenvío completado');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { reenviarFacturasConErrores };

