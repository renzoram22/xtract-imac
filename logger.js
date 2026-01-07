const fs = require('fs');
const path = require('path');

/**
 * Logger avanzado para tracking de errores y respuestas de la API
 */
class InvoiceLogger {
    constructor() {
        this.logDir = './logs';
        this.ensureLogDirectory();
    }

    /**
     * Crear directorio de logs si no existe
     */
    ensureLogDirectory() {
        if (!fs.existsSync(this.logDir)) {
            fs.mkdirSync(this.logDir, { recursive: true });
        }
    }

    /**
     * Generar nombre de archivo de log con timestamp
     */
    getLogFileName(prefix = 'invoice') {
        const now = new Date();
        const dateStr = now.toISOString().split('T')[0];
        const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
        return `${prefix}_${dateStr}_${timeStr}.log`;
    }

    /**
     * Log de error detallado
     */
    logError(invoice, error, context = {}) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            type: 'ERROR',
            invoice: invoice.referenciaProveedor || invoice.id || 'UNKNOWN',
            error: {
                message: error.message,
                stack: error.stack,
                ...context
            }
        };

        // Log a consola
        console.error(`❌ ERROR LOG: ${logEntry.invoice}`);
        console.error(`   💬 ${error.message}`);
        
        if (error.response) {
            console.error(`   📊 Status: ${error.response.status} ${error.response.statusText}`);
            console.error(`   📋 Data:`, JSON.stringify(error.response.data, null, 2));
        }

        // Log a archivo
        this.writeToFile('errors', logEntry);
    }

    /**
     * Log de respuesta exitosa
     */
    logSuccess(invoice, response, context = {}) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            type: 'SUCCESS',
            invoice: invoice.referenciaProveedor || invoice.id || 'UNKNOWN',
            response: {
                status: response.status,
                statusText: response.statusText,
                data: response.data,
                ...context
            }
        };

        // Log a consola
        console.log(`✅ SUCCESS LOG: ${logEntry.invoice}`);
        console.log(`   📊 Status: ${response.status} ${response.statusText}`);
        console.log(`   📋 Data:`, JSON.stringify(response.data, null, 2));

        // Log a archivo
        this.writeToFile('success', logEntry);
    }

    /**
     * Log de validación de datos
     */
    logValidation(invoice, validationResult) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            type: 'VALIDATION',
            invoice: invoice.referenciaProveedor || invoice.id || 'UNKNOWN',
            validation: validationResult
        };

        // Log a consola
        if (validationResult.isValid) {
            console.log(`✅ VALIDATION LOG: ${logEntry.invoice} - Válido`);
        } else {
            console.warn(`⚠️  VALIDATION LOG: ${logEntry.invoice} - Inválido`);
            console.warn(`   ❌ Errores:`, validationResult.errors);
        }

        // Log a archivo
        this.writeToFile('validation', logEntry);
    }

    /**
     * Log de resumen de procesamiento
     */
    logSummary(summary) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            type: 'SUMMARY',
            summary: {
                total: summary.totalItems,
                successful: summary.successfulItems,
                failed: summary.failedItems,
                duration: summary.duration,
                startTime: summary.startTime,
                endTime: summary.endTime
            }
        };

        // Log a consola
        console.log(`📊 SUMMARY LOG:`);
        console.log(`   📋 Total: ${summary.totalItems}`);
        console.log(`   ✅ Exitosos: ${summary.successfulItems}`);
        console.log(`   ❌ Fallidos: ${summary.failedItems}`);
        console.log(`   ⏱️  Duración: ${summary.duration}`);

        // Log a archivo
        this.writeToFile('summary', logEntry);
    }

    /**
     * Escribir log a archivo
     */
    writeToFile(type, data) {
        try {
            const fileName = this.getLogFileName(type);
            const filePath = path.join(this.logDir, fileName);
            
            // Leer logs existentes o crear array vacío
            let logs = [];
            if (fs.existsSync(filePath)) {
                const content = fs.readFileSync(filePath, 'utf8');
                try {
                    logs = JSON.parse(content);
                } catch (e) {
                    logs = [];
                }
            }
            
            // Agregar nuevo log
            logs.push(data);
            
            // Escribir archivo
            fs.writeFileSync(filePath, JSON.stringify(logs, null, 2));
            
        } catch (error) {
            console.error(`❌ Error escribiendo log: ${error.message}`);
        }
    }

    /**
     * Leer logs de un tipo específico
     */
    readLogs(type, limit = 100) {
        try {
            const files = fs.readdirSync(this.logDir);
            const typeFiles = files.filter(f => f.startsWith(type));
            
            if (typeFiles.length === 0) {
                return [];
            }
            
            // Tomar el archivo más reciente
            const latestFile = typeFiles.sort().reverse()[0];
            const filePath = path.join(this.logDir, latestFile);
            
            const content = fs.readFileSync(filePath, 'utf8');
            const logs = JSON.parse(content);
            
            return logs.slice(-limit); // Últimos N logs
            
        } catch (error) {
            console.error(`❌ Error leyendo logs: ${error.message}`);
            return [];
        }
    }

    /**
     * Limpiar logs antiguos (más de 7 días)
     */
    cleanupOldLogs() {
        try {
            const files = fs.readdirSync(this.logDir);
            const now = new Date();
            const sevenDaysAgo = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));
            
            let deletedCount = 0;
            
            files.forEach(file => {
                const filePath = path.join(this.logDir, file);
                const stats = fs.statSync(filePath);
                
                if (stats.mtime < sevenDaysAgo) {
                    fs.unlinkSync(filePath);
                    deletedCount++;
                }
            });
            
            if (deletedCount > 0) {
                console.log(`🧹 Limpieza de logs: ${deletedCount} archivos antiguos eliminados`);
            }
            
        } catch (error) {
            console.error(`❌ Error limpiando logs: ${error.message}`);
        }
    }
}

// Instancia global del logger
const logger = new InvoiceLogger();

module.exports = logger;

