const fs = require('fs');
const path = require('path');

// Archivo para guardar discrepancias
const DISCREPANCY_LOG_FILE = path.join(__dirname, 'discrepancies.json');

/**
 * Cargar discrepancias desde el archivo JSON
 */
function loadDiscrepancies() {
    try {
        if (fs.existsSync(DISCREPANCY_LOG_FILE)) {
            const data = fs.readFileSync(DISCREPANCY_LOG_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.warn('⚠️  Error cargando archivo de discrepancias:', error.message);
    }
    return [];
}

/**
 * Guardar discrepancias en el archivo JSON
 */
function saveDiscrepancies(discrepancies) {
    try {
        fs.writeFileSync(DISCREPANCY_LOG_FILE, JSON.stringify(discrepancies, null, 2));
        console.log(`💾 Discrepancias guardadas en: ${DISCREPANCY_LOG_FILE}`);
    } catch (error) {
        console.error('❌ Error guardando discrepancias:', error.message);
    }
}

/**
 * Agregar una discrepancia al log
 */
function logDiscrepancy(xtractId, imacId, discrepancyData) {
    const discrepancies = loadDiscrepancies();
    
    const newDiscrepancy = {
        xtractId,
        imacId,
        timestamp: new Date().toISOString(),
        ...discrepancyData
    };
    
    // Verificar si ya existe una discrepancia para este Xtract ID
    const existingIndex = discrepancies.findIndex(entry => entry.xtractId === xtractId);
    if (existingIndex >= 0) {
        discrepancies[existingIndex] = newDiscrepancy;
        console.log(`🔄 Actualizando discrepancia para Xtract ID: ${xtractId}`);
    } else {
        discrepancies.push(newDiscrepancy);
        console.log(`➕ Agregando nueva discrepancia para Xtract ID: ${xtractId}`);
    }
    
    saveDiscrepancies(discrepancies);
    return newDiscrepancy;
}

/**
 * Obtener estadísticas de discrepancias
 */
function getDiscrepancyStats() {
    const discrepancies = loadDiscrepancies();
    
    const stats = {
        total: discrepancies.length,
        byMonth: {},
        totalDiscrepancyAmount: 0,
        averageDiscrepancy: 0
    };
    
    discrepancies.forEach(discrepancy => {
        const month = new Date(discrepancy.timestamp).toISOString().substring(0, 7); // YYYY-MM
        stats.byMonth[month] = (stats.byMonth[month] || 0) + 1;
        stats.totalDiscrepancyAmount += Math.abs(discrepancy.diferencia || 0);
    });
    
    if (stats.total > 0) {
        stats.averageDiscrepancy = stats.totalDiscrepancyAmount / stats.total;
    }
    
    return stats;
}

module.exports = {
    loadDiscrepancies,
    saveDiscrepancies,
    logDiscrepancy,
    getDiscrepancyStats
};



