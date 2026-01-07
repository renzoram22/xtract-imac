const { loadDiscrepancies, getDiscrepancyStats } = require('./discrepancy-logger');

/**
 * Función para mostrar discrepancias registradas
 */
function viewDiscrepancies() {
    console.log('📊 DISCREPANCIAS DE TOTALES REGISTRADAS\n');
    
    const discrepancies = loadDiscrepancies();
    const stats = getDiscrepancyStats();
    
    if (discrepancies.length === 0) {
        console.log('✅ No se encontraron discrepancias registradas');
        return;
    }
    
    console.log(`📈 ESTADÍSTICAS GENERALES:`);
    console.log(`   - Total de discrepancias: ${stats.total}`);
    console.log(`   - Monto total de discrepancias: $${stats.totalDiscrepancyAmount.toLocaleString()}`);
    console.log(`   - Diferencia promedio: $${stats.averageDiscrepancy.toLocaleString()}`);
    
    if (Object.keys(stats.byMonth).length > 0) {
        console.log(`\n📅 DISCREPANCIAS POR MES:`);
        Object.entries(stats.byMonth).forEach(([month, count]) => {
            console.log(`   - ${month}: ${count} discrepancias`);
        });
    }
    
    console.log(`\n📋 DETALLE DE DISCREPANCIAS:`);
    console.log('=' .repeat(120));
    
    discrepancies.forEach((discrepancy, index) => {
        console.log(`\n${index + 1}. Factura ${discrepancy.numeroFactura}`);
        console.log(`   📅 Fecha: ${new Date(discrepancy.timestamp).toLocaleString()}`);
        console.log(`   🆔 Xtract ID: ${discrepancy.xtractId}`);
        console.log(`   🆔 IMAC ID: ${discrepancy.imacId || 'N/A'}`);
        console.log(`   🏢 Proveedor: ${discrepancy.proveedor}`);
        console.log(`   💰 Total Xtract: $${discrepancy.totalXtract.toLocaleString()}`);
        console.log(`   💰 Subtotal sin IVA: $${discrepancy.subtotalSinIva.toLocaleString()}`);
        console.log(`   💰 Suma Impuestos: $${discrepancy.sumaImpuestos.toLocaleString()}`);
        console.log(`   💰 Total Calculado: $${discrepancy.totalCalculado.toLocaleString()}`);
        console.log(`   ⚠️  Diferencia: $${discrepancy.diferencia.toLocaleString()}`);
        console.log(`   🔧 Ajuste Aplicado: ${discrepancy.ajusteAplicado}`);
        console.log(`   📤 Enviado a IMAC: ${discrepancy.enviadoAImac ? 'Sí' : 'No'}`);
    });
    
    console.log('\n' + '=' .repeat(120));
    console.log('✅ Visualización completada');
}

// Ejecutar si se llama directamente
if (require.main === module) {
    viewDiscrepancies();
}

module.exports = {
    viewDiscrepancies
};



