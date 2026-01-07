#!/usr/bin/env node

const { invoiceMonitor } = require('./invoice-monitor');

/**
 * Script para iniciar el sistema de monitoreo de facturas en producción
 * Uso: node start-monitor.js [intervalo_en_segundos]
 */

async function startMonitoring() {
    console.log('🚀 Iniciando sistema de monitoreo de facturas...\n');
    
    try {
        // Obtener intervalo desde argumentos de línea de comandos
        const intervalArg = process.argv[2];
        let intervalMs = 5 * 60 * 1000; // 5 minutos por defecto
        
        if (intervalArg) {
            const intervalSeconds = parseInt(intervalArg);
            if (isNaN(intervalSeconds) || intervalSeconds < 30) {
                console.log('⚠️  Intervalo inválido. Usando 5 minutos por defecto.');
            } else {
                intervalMs = intervalSeconds * 1000;
                console.log(`⏰ Configurado para verificar cada ${intervalSeconds} segundos`);
            }
        } else {
            console.log('⏰ Verificando cada 5 minutos (300 segundos)');
        }
        
        // Iniciar monitoreo
        await invoiceMonitor.start(intervalMs);
        
        console.log('\n✅ Sistema de monitoreo iniciado correctamente');
        console.log('📊 Para ver estadísticas, ejecuta: node get-stats.js');
        console.log('🛑 Para detener, presiona Ctrl+C\n');
        
        // Mantener el proceso activo
        process.stdin.resume();
        
    } catch (error) {
        console.error('❌ Error iniciando monitoreo:', error.message);
        process.exit(1);
    }
}

// Manejo de señales para detener el monitoreo
process.on('SIGINT', async () => {
    console.log('\n🛑 Deteniendo monitoreo...');
    invoiceMonitor.stop();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('\n🛑 Deteniendo monitoreo...');
    invoiceMonitor.stop();
    process.exit(0);
});

// Iniciar monitoreo
startMonitoring();














