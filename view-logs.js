const logger = require('./logger');

/**
 * Script para revisar logs de procesamiento de invoices
 */
async function viewLogs() {
    console.log('📋 VISOR DE LOGS DE INVOICES\n');
    
    // Mostrar opciones
    console.log('Opciones disponibles:');
    console.log('1. Ver logs de errores');
    console.log('2. Ver logs de éxito');
    console.log('3. Ver logs de validación');
    console.log('4. Ver logs de resumen');
    console.log('5. Ver todos los logs');
    console.log('6. Limpiar logs antiguos');
    console.log('7. Estadísticas de logs');
    
    // Obtener argumentos de línea de comandos
    const args = process.argv.slice(2);
    const option = args[0] || '1';
    
    switch (option) {
        case '1':
        case 'errors':
            console.log('\n❌ LOGS DE ERRORES:');
            const errors = logger.readLogs('errors', 20);
            if (errors.length === 0) {
                console.log('   No hay logs de errores');
            } else {
                errors.forEach((log, index) => {
                    console.log(`\n📄 Error ${index + 1}: ${log.invoice}`);
                    console.log(`   ⏰ ${log.timestamp}`);
                    console.log(`   💬 ${log.error.message}`);
                    if (log.error.status) {
                        console.log(`   📊 Status: ${log.error.status} ${log.error.statusText}`);
                    }
                });
            }
            break;
            
        case '2':
        case 'success':
            console.log('\n✅ LOGS DE ÉXITO:');
            const successes = logger.readLogs('success', 20);
            if (successes.length === 0) {
                console.log('   No hay logs de éxito');
            } else {
                successes.forEach((log, index) => {
                    console.log(`\n📄 Éxito ${index + 1}: ${log.invoice}`);
                    console.log(`   ⏰ ${log.timestamp}`);
                    console.log(`   📊 Status: ${log.response.status} ${log.response.statusText}`);
                });
            }
            break;
            
        case '3':
        case 'validation':
            console.log('\n🔍 LOGS DE VALIDACIÓN:');
            const validations = logger.readLogs('validation', 20);
            if (validations.length === 0) {
                console.log('   No hay logs de validación');
            } else {
                validations.forEach((log, index) => {
                    console.log(`\n📄 Validación ${index + 1}: ${log.invoice}`);
                    console.log(`   ⏰ ${log.timestamp}`);
                    console.log(`   ✅ Válido: ${log.validation.isValid}`);
                    if (!log.validation.isValid && log.validation.errors) {
                        console.log(`   ❌ Errores: ${log.validation.errors.join(', ')}`);
                    }
                });
            }
            break;
            
        case '4':
        case 'summary':
            console.log('\n📊 LOGS DE RESUMEN:');
            const summaries = logger.readLogs('summary', 10);
            if (summaries.length === 0) {
                console.log('   No hay logs de resumen');
            } else {
                summaries.forEach((log, index) => {
                    console.log(`\n📋 Resumen ${index + 1}:`);
                    console.log(`   ⏰ ${log.timestamp}`);
                    console.log(`   📋 Total: ${log.summary.total}`);
                    console.log(`   ✅ Exitosos: ${log.summary.successful}`);
                    console.log(`   ❌ Fallidos: ${log.summary.failed}`);
                    console.log(`   ⏱️  Duración: ${log.summary.duration}`);
                });
            }
            break;
            
        case '5':
        case 'all':
            console.log('\n📋 TODOS LOS LOGS:');
            ['errors', 'success', 'validation', 'summary'].forEach(type => {
                console.log(`\n--- ${type.toUpperCase()} ---`);
                const logs = logger.readLogs(type, 5);
                if (logs.length === 0) {
                    console.log(`   No hay logs de ${type}`);
                } else {
                    logs.forEach((log, index) => {
                        console.log(`   ${index + 1}. ${log.invoice || 'N/A'} - ${log.timestamp}`);
                    });
                }
            });
            break;
            
        case '6':
        case 'cleanup':
            console.log('\n🧹 LIMPIANDO LOGS ANTIGUOS...');
            logger.cleanupOldLogs();
            break;
            
        case '7':
        case 'stats':
            console.log('\n📊 ESTADÍSTICAS DE LOGS:');
            const stats = {};
            ['errors', 'success', 'validation', 'summary'].forEach(type => {
                const logs = logger.readLogs(type, 1000);
                stats[type] = logs.length;
            });
            
            console.log(`   ❌ Errores: ${stats.errors}`);
            console.log(`   ✅ Éxitos: ${stats.success}`);
            console.log(`   🔍 Validaciones: ${stats.validation}`);
            console.log(`   📋 Resúmenes: ${stats.summary}`);
            
            if (stats.errors > 0 && stats.success > 0) {
                const errorRate = ((stats.errors / (stats.errors + stats.success)) * 100).toFixed(2);
                console.log(`   📈 Tasa de error: ${errorRate}%`);
            }
            break;
            
        default:
            console.log('\n❌ Opción no válida. Usa: node view-logs.js [opción]');
            console.log('   Opciones: 1-7, errors, success, validation, summary, all, cleanup, stats');
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    viewLogs().catch(console.error);
}

module.exports = { viewLogs };

