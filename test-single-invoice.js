const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { extractTransformAndSend, logDiscrepancyAfterSend } = require('./index');
const config = require('./config');

// Archivo para guardar los IDs de envío
const SENT_INVOICES_FILE = path.join(__dirname, 'sent-invoices.json');

/**
 * Cargar IDs de facturas enviadas desde el archivo JSON
 */
function loadSentInvoices() {
    try {
        if (fs.existsSync(SENT_INVOICES_FILE)) {
            const data = fs.readFileSync(SENT_INVOICES_FILE, 'utf8');
            
            // Verificar si el archivo está vacío o solo tiene espacios
            if (!data.trim()) {
                console.warn('⚠️  Archivo de facturas enviadas está vacío, inicializando...');
                saveSentInvoices([]);
                return [];
            }
            
            const parsed = JSON.parse(data);
            
            // Verificar que sea un array
            if (!Array.isArray(parsed)) {
                console.warn('⚠️  Formato incorrecto en archivo de facturas enviadas, reparando...');
                saveSentInvoices([]);
                return [];
            }
            
            return parsed;
        }
    } catch (error) {
        console.warn('⚠️  Error cargando archivo de facturas enviadas:', error.message);
        console.warn('🔧 Reparando archivo...');
        
        // Intentar reparar el archivo
        try {
            saveSentInvoices([]);
            console.log('✅ Archivo reparado exitosamente');
        } catch (repairError) {
            console.error('❌ Error reparando archivo:', repairError.message);
        }
    }
    return [];
}

/**
 * Guardar IDs de facturas enviadas en el archivo JSON
 */
function saveSentInvoices(sentInvoices) {
    try {
        fs.writeFileSync(SENT_INVOICES_FILE, JSON.stringify(sentInvoices, null, 2));
        console.log(`💾 IDs guardados en: ${SENT_INVOICES_FILE}`);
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
    
    // Mapear el estado basado en la respuesta
    const mappedStatus = status === 'FAILED' ? 'ERROR_ENVIO' : mapImacStatus(response);
    
    const newEntry = {
        xtractId,
        imacId,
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

/**
 * Función para probar el envío de una sola factura desde Xtract a iMac
 * @param {string} invoiceId - ID de la factura en Xtract
 * @param {boolean} showBodyOnly - Si true, solo muestra el body sin enviar
 */
async function testSingleInvoice(invoiceId = '11358678', showBodyOnly = false) {
    console.log(`🧪 Probando factura individual ID: ${invoiceId}...\n`);
    
    try {
        // 1. Obtener factura individual de Xtract
        console.log('📥 Obteniendo factura de Xtract...');
        const xtractResponse = await axios.get(`https://api.xtract.app/api/v1/invoices/${invoiceId}`, {
            headers: {
                'Authorization': `Bearer ${config.sourceApi.token}`,
                'Content-Type': 'application/json'
            },
            timeout: config.request.timeout
        });

        if (!xtractResponse.data) {
            throw new Error('No se recibieron datos de Xtract');
        }

        console.log('✅ Factura obtenida exitosamente de Xtract');
        console.log(`📄 Datos originales:`);
        console.log(`   - ID: ${xtractResponse.data.id}`);
        console.log(`   - Número: ${xtractResponse.data.number}`);
        console.log(`   - Proveedor: ${xtractResponse.data.provider_business_name}`);
        console.log(`   - Tipo: ${xtractResponse.data.extras?.type}`);
        console.log(`   - Total: $${xtractResponse.data.total_amount}`);
        console.log(`   - Productos: ${xtractResponse.data.products?.length || 0}`);
        console.log(`   - Impuestos: ${xtractResponse.data.taxes?.length || 0}\n`);

        // 2. Mapear datos primero para mostrar el body
        console.log('🔄 Mapeando datos de Xtract a formato IMAC...');
        
        const { mapInvoices } = require('./index');
        const mappingResult = await mapInvoices({ data: [xtractResponse.data] });
        
        if (!mappingResult.mappedInvoices || mappingResult.mappedInvoices.length === 0) {
            throw new Error('No se pudieron mapear los datos');
        }
        
        console.log('✅ Datos mapeados exitosamente');
        console.log('\n📋 BODY QUE SE ENVÍA A IMAC:');
        console.log('=' .repeat(80));
        console.log(JSON.stringify(mappingResult.mappedInvoices[0], null, 2));
        console.log('=' .repeat(80));
        
        // Mostrar resumen de impuestos no mapeados si los hay
        if (mappingResult.unmappedTaxes && mappingResult.unmappedTaxes.length > 0) {
            console.log('\n⚠️  IMPUESTOS NO MAPEADOS:');
            console.log('=' .repeat(80));
            mappingResult.unmappedTaxes.forEach(invoiceUnmapped => {
                console.log(`📄 Factura ${invoiceUnmapped.invoiceNumber || invoiceUnmapped.invoiceId}:`);
                invoiceUnmapped.unmappedTaxes.forEach(tax => {
                    console.log(`   - Key: "${tax.key}" | Monto: $${tax.amount} | Tasa: ${tax.tasa}%`);
                });
            });
            console.log('=' .repeat(80));
            console.log('💡 Agregar estos impuestos al archivo mapeo_xtract_impuestos.json para incluirlos en el envío a IMAC');
        }
        
        // 3. Enviar a IMAC (solo si no es showBodyOnly)
        if (!showBodyOnly) {
            console.log('\n🔄 Enviando a iMac...');
            
            const sourceEndpoint = `https://api.xtract.app/api/v1/invoices/${invoiceId}`;
            const targetEndpoint = `${config.targetApi.url}?token=${config.targetApi.token}`;
            
            const result = await extractTransformAndSend(
                sourceEndpoint,
                targetEndpoint,
                mapInvoices
            );
            
            if (!result.success) {
                throw new Error(result.error || 'Error en el proceso');
            }

            console.log('✅ Proceso completado exitosamente');
            console.log(`📄 Resultado:`);
            console.log(`   - Total procesados: ${result.summary.total}`);
            console.log(`   - Exitosos: ${result.summary.successful}`);
            console.log(`   - Fallidos: ${result.summary.failed}`);
            
            if (result.sentResults && result.sentResults.length > 0) {
                const sentResult = result.sentResults[0];
                
                // Verificar si IMAC devolvió errores (puede estar en diferentes ubicaciones de la respuesta)
                const hasErrors = (sentResult.response?.errores && sentResult.response.errores.length > 0) ||
                                 (sentResult.response?.response?.errores && sentResult.response.response.errores.length > 0);
                
                if (sentResult.success && !hasErrors) {
                    // Éxito sin errores
                    // Usar imacId del resultado si está disponible, sino extraerlo de la respuesta
                    const imacId = sentResult.imacId || sentResult.response?.response?.data?.id || sentResult.response?.id || 'N/A';
                    const status = sentResult.response?.response?.estado || sentResult.response?.estado || 'N/A';
                    
                    console.log(`   - ID en iMac: ${imacId}`);
                    console.log(`   - Estado: ${status}`);
                    
                    // Loggear discrepancias si las hay (solo si tenemos un ID válido de IMAC)
                    if (imacId !== 'N/A' && imacId !== 'ERROR') {
                        logDiscrepancyAfterSend(xtractResponse.data, imacId);
                    }
                    
                    // Si el estado es "Ingresado", actualizar Xtract
                    if (status === 'Ingresado' || status === 'ingresado' || status === 'INGRESADO') {
                        console.log(`\n📤 Actualizando Xtract con estado "Ingresado"...`);
                        try {
                            const updateData = {
                                accounted: "completed",
                                message: `Factura ingresada en IMAC con ID: ${imacId}`,
                                integration_response: {
                                    message: `Factura ingresada en IMAC con ID: ${imacId}`,
                                    imac_id: imacId,
                                    imac_status: status
                                }
                            };
                            
                            const updateResponse = await axios.put(
                                `${config.sourceApi.url}/${invoiceId}`,
                                updateData,
                                {
                                    headers: {
                                        'Authorization': `Bearer ${config.sourceApi.token}`,
                                        'Content-Type': 'application/json'
                                    },
                                    timeout: config.request.timeout
                                }
                            );
                            
                            console.log(`✅ Xtract actualizado exitosamente con estado "completed"`);
                            console.log(`   - Factura ${invoiceId} marcada como ingresada en IMAC`);
                            
                        } catch (updateError) {
                            console.error(`❌ Error actualizando Xtract:`, updateError.message);
                            if (updateError.response) {
                                console.error(`   Status: ${updateError.response.status}`);
                                console.error(`   Data:`, JSON.stringify(updateError.response.data, null, 2));
                            }
                        }
                    }
                    
                    // Guardar en JSON
                    addSentInvoice(
                        invoiceId,
                        imacId,
                        status,
                        sentResult.response
                    );
                    
                } else if (sentResult.success && hasErrors) {
                    // IMAC aceptó pero devolvió errores - estas facturas deberían haber sido actualizadas en index.js
                    const errorMessages = sentResult.response?.errores || sentResult.response?.response?.errores || [];
                    const errorText = Array.isArray(errorMessages) ? errorMessages.join(', ') : JSON.stringify(errorMessages);
                    
                    console.log(`   - ⚠️ Factura con errores de validación en IMAC`);
                    console.log(`   - Errores: ${errorText}`);
                    console.log(`   - ℹ️ Esta factura debería estar actualizada en Xtract como 'with_errors'`);
                    
                    // Guardar en JSON
                    addSentInvoice(
                        invoiceId,
                        'ERROR_VALIDATION',
                        'FAILED',
                        { error: errorText, response: sentResult.response }
                    );
                    
                } else {
                    // Error de envío
                    console.log(`   - Error: ${sentResult.error}`);
                    
                    // Guardar error en JSON también
                    addSentInvoice(
                        invoiceId,
                        'ERROR',
                        'FAILED',
                        { error: sentResult.error }
                    );
                }
            }
            
            console.log('🎉 Prueba completada exitosamente!');
        } else {
            console.log('\n🎉 Mapeo completado! (No se envió a IMAC)');
            console.log('💡 Para enviar realmente a iMac, ejecuta sin el flag --body-only');
        }

    } catch (error) {
        console.error('❌ Error durante la prueba:', error.message);
        
        if (error.response) {
            console.error('📊 Respuesta del servidor:', error.response.status, error.response.statusText);
            if (error.response.data) {
                console.error('📄 Datos de error:', JSON.stringify(error.response.data, null, 2));
            }
        }
    }
}

// Ejecutar la prueba
if (require.main === module) {
    const args = process.argv.slice(2);
    const invoiceId = args[0] || '11358678'; // Permitir pasar ID como parámetro
    const showBodyOnly = args.includes('--body-only') || args.includes('--body');
    
    console.log(`📋 Modo: ${showBodyOnly ? 'Solo mostrar body (sin enviar)' : 'Mapear y enviar'}`);
    console.log(`🆔 Factura ID: ${invoiceId}\n`);
    
    testSingleInvoice(invoiceId, showBodyOnly);
}

module.exports = {
    testSingleInvoice,
    loadSentInvoices,
    saveSentInvoices,
    addSentInvoice,
    mapImacStatus
};
