#!/usr/bin/env node

const { invoiceTracker } = require('./invoice-tracker');

/**
 * Script para consultar estadísticas del sistema de tracking de facturas
 * Uso: node get-stats.js [opción]
 * Opciones: all, pending, completed, error, provider [id]
 */

async function getStats() {
    try {
        // Conectar a Redis
        await invoiceTracker.connect();
        
        const option = process.argv[2] || 'all';
        
        switch (option) {
            case 'all':
                await showAllStats();
                break;
            case 'pending':
                await showPendingInvoices();
                break;
            case 'completed':
                await showCompletedInvoices();
                break;
            case 'error':
                await showErrorInvoices();
                break;
            case 'provider':
                const providerId = process.argv[3];
                if (providerId) {
                    await showInvoicesByProvider(providerId);
                } else {
                    console.log('❌ Debes especificar un ID de proveedor: node get-stats.js provider [id]');
                }
                break;
            default:
                console.log('❌ Opción inválida. Opciones disponibles:');
                console.log('  all - Todas las estadísticas');
                console.log('  pending - Facturas pendientes');
                console.log('  completed - Facturas completadas');
                console.log('  error - Facturas con error');
                console.log('  provider [id] - Facturas por proveedor');
        }
        
    } catch (error) {
        console.error('❌ Error obteniendo estadísticas:', error.message);
    } finally {
        await invoiceTracker.disconnect();
    }
}

async function showAllStats() {
    console.log('📊 Estadísticas Generales del Sistema\n');
    
    const stats = await invoiceTracker.getStats();
    if (stats) {
        console.log(`📋 Total de facturas: ${stats.total}`);
        console.log(`⏳ Facturas pendientes: ${stats.pending}`);
        console.log(`✅ Por estado:`);
        
        Object.entries(stats.byStatus || {}).forEach(([status, count]) => {
            const emoji = getStatusEmoji(status);
            console.log(`   ${emoji} ${status}: ${count}`);
        });
        
        console.log(`\n🕐 Última actualización: ${stats.timestamp}`);
    } else {
        console.log('❌ No se pudieron obtener estadísticas');
    }
}

async function showPendingInvoices() {
    console.log('⏳ Facturas Pendientes\n');
    
    const pendingInvoices = await invoiceTracker.getPendingInvoices();
    
    if (pendingInvoices.length === 0) {
        console.log('✅ No hay facturas pendientes');
        return;
    }
    
    console.log(`📋 Total pendientes: ${pendingInvoices.length}\n`);
    
    pendingInvoices.forEach((invoice, index) => {
        console.log(`${index + 1}. Factura ${invoice.id}`);
        console.log(`   Proveedor: ${invoice.provider}`);
        console.log(`   Importe: ${invoice.currency} ${invoice.amount}`);
        console.log(`   Enviada: ${invoice.sentAt}`);
        console.log(`   Intentos: ${invoice.attempts || 1}`);
        console.log('');
    });
}

async function showCompletedInvoices() {
    console.log('✅ Facturas Completadas\n');
    
    // Obtener todas las facturas y filtrar las completadas
    const allKeys = await invoiceTracker.client.keys('invoice:*');
    const completedInvoices = [];
    
    for (const key of allKeys) {
        const invoiceId = key.replace('invoice:', '');
        const invoiceData = await invoiceTracker.getInvoiceStatus(invoiceId);
        
        if (invoiceData && invoiceData.status === 'completed') {
            completedInvoices.push(invoiceData);
        }
    }
    
    if (completedInvoices.length === 0) {
        console.log('📭 No hay facturas completadas');
        return;
    }
    
    console.log(`📋 Total completadas: ${completedInvoices.length}\n`);
    
    completedInvoices.forEach((invoice, index) => {
        console.log(`${index + 1}. Factura ${invoice.id}`);
        console.log(`   Proveedor: ${invoice.provider}`);
        console.log(`   Importe: ${invoice.currency} ${invoice.amount}`);
        console.log(`   IMAC ID: ${invoice.imacResponse?.imacId || 'N/A'}`);
        console.log(`   Completada: ${invoice.lastUpdated}`);
        console.log('');
    });
}

async function showErrorInvoices() {
    console.log('❌ Facturas con Error\n');
    
    // Obtener todas las facturas y filtrar las con error
    const allKeys = await invoiceTracker.client.keys('invoice:*');
    const errorInvoices = [];
    
    for (const key of allKeys) {
        const invoiceId = key.replace('invoice:', '');
        const invoiceData = await invoiceTracker.getInvoiceStatus(invoiceId);
        
        if (invoiceData && invoiceData.status === 'error') {
            errorInvoices.push(invoiceData);
        }
    }
    
    if (errorInvoices.length === 0) {
        console.log('✅ No hay facturas con error');
        return;
    }
    
    console.log(`📋 Total con error: ${errorInvoices.length}\n`);
    
    errorInvoices.forEach((invoice, index) => {
        console.log(`${index + 1}. Factura ${invoice.id}`);
        console.log(`   Proveedor: ${invoice.provider}`);
        console.log(`   Importe: ${invoice.currency} ${invoice.amount}`);
        console.log(`   Error: ${invoice.statusDetails || 'Sin detalles'}`);
        console.log(`   Último intento: ${invoice.lastUpdated}`);
        console.log(`   Intentos: ${invoice.attempts || 1}`);
        console.log('');
    });
}

async function showInvoicesByProvider(providerId) {
    console.log(`🏢 Facturas del Proveedor ${providerId}\n`);
    
    const invoices = await invoiceTracker.getInvoicesByProvider(providerId);
    
    if (invoices.length === 0) {
        console.log(`📭 No hay facturas para el proveedor ${providerId}`);
        return;
    }
    
    console.log(`📋 Total de facturas: ${invoices.length}\n`);
    
    // Agrupar por estado
    const byStatus = {};
    invoices.forEach(invoice => {
        const status = invoice.status || 'unknown';
        if (!byStatus[status]) byStatus[status] = [];
        byStatus[status].push(invoice);
    });
    
    Object.entries(byStatus).forEach(([status, statusInvoices]) => {
        const emoji = getStatusEmoji(status);
        console.log(`${emoji} ${status.toUpperCase()}: ${statusInvoices.length} facturas`);
        
        statusInvoices.forEach(invoice => {
            console.log(`   - ${invoice.id}: ${invoice.currency} ${invoice.amount} (${invoice.sentAt})`);
        });
        console.log('');
    });
}

function getStatusEmoji(status) {
    const emojis = {
        'sent': '📤',
        'pending': '⏳',
        'completed': '✅',
        'error': '❌',
        'cancelled': '🚫',
        'unknown': '❓'
    };
    return emojis[status] || '❓';
}

// Ejecutar el script
if (require.main === module) {
    getStats()
        .then(() => {
            console.log('\n🎉 Consulta completada');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Error en la consulta:', error);
            process.exit(1);
        });
}

module.exports = { getStats };














