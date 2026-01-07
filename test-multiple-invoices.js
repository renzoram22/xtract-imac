const { testSingleInvoice } = require('./test-single-invoice');

// Lista de IDs de facturas a procesar
const invoiceIds = [
    '11608492',
    '11608493',
    '11608495',
    '11608505',
    '11608506',
    '11610717',
    '11612621',
    '11612624',
    '11613923',
    '11614507',
    '11614508',
    '11614509',
    '11614510',
    '11614511',
    '11614774',
    '11614903',
    '11615111',
    '11615118',
    '11615119',
    '11616494',
    '11616495',
    '11616533',
    '11617311',
    '11617368',
    '11617560',
    '11617561',
    '11617564',
    '11618534',
    '11619190',
    '11619191',
    '11619192',
    '11619193',
    '11619195',
    '11619879',
    '11620197',
    '11620341',
    '11620365',
    '11620576',
    '11620577'
];

/**
 * Procesar múltiples facturas
 * @param {boolean} showBodyOnly - Si true, solo muestra el body sin enviar
 */
async function testMultipleInvoices(showBodyOnly = true) {
    console.log(`🚀 Procesando ${invoiceIds.length} facturas...`);
    console.log(`📋 Modo: ${showBodyOnly ? 'Solo mostrar body (sin enviar)' : 'Mapear y enviar a IMAC'}\n`);
    console.log('='.repeat(80));
    
    const results = {
        total: invoiceIds.length,
        successful: 0,
        failed: 0,
        errors: []
    };
    
    for (let i = 0; i < invoiceIds.length; i++) {
        const invoiceId = invoiceIds[i];
        console.log(`\n[${i + 1}/${invoiceIds.length}] Procesando factura ID: ${invoiceId}`);
        console.log('-'.repeat(80));
        
        try {
            await testSingleInvoice(invoiceId, showBodyOnly);
            results.successful++;
            console.log(`✅ Factura ${invoiceId} procesada exitosamente`);
        } catch (error) {
            results.failed++;
            const errorMsg = `Factura ${invoiceId}: ${error.message}`;
            results.errors.push(errorMsg);
            console.error(`❌ Error procesando factura ${invoiceId}:`, error.message);
        }
        
        // Pequeña pausa entre facturas para no saturar
        if (i < invoiceIds.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000)); // 1 segundo de pausa
        }
    }
    
    // Resumen final
    console.log('\n' + '='.repeat(80));
    console.log('📊 RESUMEN FINAL');
    console.log('='.repeat(80));
    console.log(`Total procesadas: ${results.total}`);
    console.log(`✅ Exitosas: ${results.successful}`);
    console.log(`❌ Fallidas: ${results.failed}`);
    
    if (results.errors.length > 0) {
        console.log('\n❌ ERRORES:');
        results.errors.forEach(error => {
            console.log(`   - ${error}`);
        });
    }
    
    console.log('\n🎉 Proceso completado!');
}

// Ejecutar
if (require.main === module) {
    const args = process.argv.slice(2);
    const showBodyOnly = !args.includes('--send'); // Por defecto solo mostrar body
    
    testMultipleInvoices(showBodyOnly)
        .then(() => {
            console.log('\n✅ Todas las facturas procesadas');
            process.exit(0);
        })
        .catch(error => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { testMultipleInvoices };


