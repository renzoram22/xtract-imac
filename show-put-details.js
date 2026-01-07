const config = require('./config');

/**
 * Script para mostrar cómo se construye la URL del PUT y qué datos se envían
 */

function showPutRequestDetails() {
    console.log('🔍 Detalles del PUT request a Xtract:\n');
    
    // Datos de ejemplo
    const xtractId = '11455490';
    const imacId = '255397';
    const message = 'Caso no contemplado';
    
    console.log('📊 Configuración:');
    console.log(`   sourceApi.url: ${config.sourceApi.url}`);
    console.log(`   sourceApi.token: ${config.sourceApi.token.substring(0, 20)}...`);
    console.log('');
    
    console.log('🔗 URL construida:');
    const url = `${config.sourceApi.url}/${xtractId}`;
    console.log(`   ${url}`);
    console.log('');
    
    console.log('📤 Datos que se envían:');
    const updateData = {
        accounted: "with_errors",
        message: `Factura ingresada en IMAC con ID: ${imacId}. ${message}`,
        integration_response: {
            message: `Factura ingresada en IMAC con ID: ${imacId}. ${message}`
        }
    };
    console.log(JSON.stringify(updateData, null, 2));
    console.log('');
    
    console.log('📋 Headers:');
    const headers = {
        'Authorization': `Bearer ${config.sourceApi.token}`,
        'Content-Type': 'application/json'
    };
    console.log(`   Authorization: Bearer ${config.sourceApi.token.substring(0, 20)}...`);
    console.log(`   Content-Type: application/json`);
    console.log('');
    
    console.log('⏱️  Timeout:');
    console.log(`   ${config.request.timeout}ms`);
    console.log('');
    
    console.log('🔧 Comando completo equivalente:');
    console.log(`curl -X PUT "${url}" \\`);
    console.log(`  -H "Authorization: Bearer ${config.sourceApi.token}" \\`);
    console.log(`  -H "Content-Type: application/json" \\`);
    console.log(`  -d '${JSON.stringify(updateData)}'`);
    console.log('');
    
    console.log('✅ Corrección aplicada:');
    console.log('   ❌ Antes: config.sourceApi.baseUrl (no existe)');
    console.log('   ✅ Ahora: config.sourceApi.url (correcto)');
}

// Ejecutar
if (require.main === module) {
    showPutRequestDetails();
}

module.exports = { showPutRequestDetails };













































