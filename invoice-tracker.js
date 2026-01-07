const redis = require('redis');
const config = require('./config');

/**
 * Sistema de tracking de facturas enviadas a IMAC
 * Permite registrar, consultar y actualizar el estado de las facturas
 */
class InvoiceTracker {
    constructor() {
        this.client = null;
        this.isConnected = false;
        this.retryAttempts = 0;
        this.maxRetries = 5;
    }

    /**
     * Conectar a Redis
     */
    async connect() {
        try {
            // Configuración de Redis (puedes cambiar estos valores)
            const redisConfig = {
                host: process.env.REDIS_HOST || 'localhost',
                port: process.env.REDIS_PORT || 6379,
                password: process.env.REDIS_PASSWORD || null,
                db: process.env.REDIS_DB || 0,
                retry_strategy: (options) => {
                    if (options.error && options.error.code === 'ECONNREFUSED') {
                        console.log('❌ Redis no disponible, reintentando...');
                        return Math.min(options.attempt * 100, 3000);
                    }
                    return Math.min(options.attempt * 100, 3000);
                }
            };

            this.client = redis.createClient(redisConfig);

            this.client.on('connect', () => {
                console.log('✅ Conectado a Redis');
                this.isConnected = true;
                this.retryAttempts = 0;
            });

            this.client.on('error', (err) => {
                console.error('❌ Error de Redis:', err.message);
                this.isConnected = false;
            });

            this.client.on('end', () => {
                console.log('🔌 Desconectado de Redis');
                this.isConnected = false;
            });

            await this.client.connect();
            return true;

        } catch (error) {
            console.error('❌ Error conectando a Redis:', error.message);
            return false;
        }
    }

    /**
     * Desconectar de Redis
     */
    async disconnect() {
        if (this.client && this.isConnected) {
            await this.client.quit();
            this.isConnected = false;
        }
    }

    /**
     * Registrar una factura enviada
     * @param {Object} invoice - Datos de la factura
     * @param {string} status - Estado inicial ('sent', 'pending', 'error')
     * @param {Object} response - Respuesta del servidor IMAC
     */
    async trackInvoice(invoice, status = 'sent', response = null) {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, usando logs locales');
            return this.logToFile(invoice, status, response);
        }

        try {
            const invoiceKey = `invoice:${invoice.referenciaProveedor}`;
            const timestamp = new Date().toISOString();
            
            // Datos de la factura para tracking
            const invoiceData = {
                id: invoice.referenciaProveedor,
                status: status,
                sentAt: timestamp,
                lastUpdated: timestamp,
                attempts: 1,
                provider: invoice.proveedor,
                amount: invoice.importeTotalOrigen,
                currency: invoice.moneda,
                description: invoice.descripcion,
                imacResponse: JSON.stringify(response),
                source: 'xtract_api'
            };

            // Guardar en Redis con TTL de 30 días
            await this.client.hSet(invoiceKey, invoiceData);
            await this.client.expire(invoiceKey, 30 * 24 * 60 * 60); // 30 días

            // Agregar a la lista de facturas pendientes si es necesario
            if (status === 'sent' || status === 'pending') {
                await this.client.zAdd('pending_invoices', {
                    score: Date.now(),
                    value: invoice.referenciaProveedor
                });
            }

            // Agregar a la lista de facturas por proveedor
            await this.client.sAdd(`provider:${invoice.proveedor}:invoices`, invoice.referenciaProveedor);

            console.log(`📝 Factura ${invoice.referenciaProveedor} registrada para tracking`);
            return true;

        } catch (error) {
            console.error('❌ Error registrando factura:', error.message);
            return this.logToFile(invoice, status, response);
        }
    }

    /**
     * Actualizar estado de una factura
     * @param {string} invoiceId - ID de la factura
     * @param {string} newStatus - Nuevo estado
     * @param {Object} details - Detalles adicionales
     */
    async updateInvoiceStatus(invoiceId, newStatus, details = {}) {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, no se puede actualizar estado');
            return false;
        }

        try {
            const invoiceKey = `invoice:${invoiceId}`;
            const timestamp = new Date().toISOString();

            // Actualizar estado
            await this.client.hSet(invoiceKey, {
                status: newStatus,
                lastUpdated: timestamp,
                lastStatus: newStatus,
                statusDetails: JSON.stringify(details)
            });

            // Si la factura ya no está pendiente, remover de la lista
            if (newStatus === 'completed' || newStatus === 'error' || newStatus === 'cancelled') {
                await this.client.zRem('pending_invoices', invoiceId);
            }

            console.log(`🔄 Estado de factura ${invoiceId} actualizado a: ${newStatus}`);
            return true;

        } catch (error) {
            console.error('❌ Error actualizando estado:', error.message);
            return false;
        }
    }

    /**
     * Consultar estado de una factura
     * @param {string} invoiceId - ID de la factura
     */
    async getInvoiceStatus(invoiceId) {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, no se puede consultar estado');
            return null;
        }

        try {
            const invoiceKey = `invoice:${invoiceId}`;
            const invoiceData = await this.client.hGetAll(invoiceKey);
            
            if (Object.keys(invoiceData).length === 0) {
                return null; // Factura no encontrada
            }

            return invoiceData;

        } catch (error) {
            console.error('❌ Error consultando estado:', error.message);
            return null;
        }
    }

    /**
     * Obtener todas las facturas pendientes
     */
    async getPendingInvoices() {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, no se pueden obtener facturas pendientes');
            return [];
        }

        try {
            const pendingIds = await this.client.zRange('pending_invoices', 0, -1);
            const pendingInvoices = [];

            for (const id of pendingIds) {
                const status = await this.getInvoiceStatus(id);
                if (status) {
                    pendingInvoices.push(status);
                }
            }

            return pendingInvoices;

        } catch (error) {
            console.error('❌ Error obteniendo facturas pendientes:', error.message);
            return [];
        }
    }

    /**
     * Obtener facturas por proveedor
     * @param {number} providerId - ID del proveedor
     */
    async getInvoicesByProvider(providerId) {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, no se pueden obtener facturas por proveedor');
            return [];
        }

        try {
            const invoiceIds = await this.client.sMembers(`provider:${providerId}:invoices`);
            const invoices = [];

            for (const id of invoiceIds) {
                const status = await this.getInvoiceStatus(id);
                if (status) {
                    invoices.push(status);
                }
            }

            return invoices;

        } catch (error) {
            console.error('❌ Error obteniendo facturas por proveedor:', error.message);
            return [];
        }
    }

    /**
     * Obtener estadísticas generales
     */
    async getStats() {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, no se pueden obtener estadísticas');
            return null;
        }

        try {
            const pendingCount = await this.client.zCard('pending_invoices');
            const totalInvoices = await this.client.dbSize();
            
            // Contar por estado
            const allKeys = await this.client.keys('invoice:*');
            const statusCounts = {};

            for (const key of allKeys) {
                const status = await this.client.hGet(key, 'status');
                statusCounts[status] = (statusCounts[status] || 0) + 1;
            }

            return {
                total: totalInvoices,
                pending: pendingCount,
                byStatus: statusCounts,
                timestamp: new Date().toISOString()
            };

        } catch (error) {
            console.error('❌ Error obteniendo estadísticas:', error.message);
            return null;
        }
    }

    /**
     * Limpiar facturas antiguas (más de 30 días)
     */
    async cleanupOldInvoices() {
        if (!this.isConnected) {
            console.warn('⚠️  Redis no conectado, no se puede limpiar facturas antiguas');
            return false;
        }

        try {
            const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
            const oldInvoices = await this.client.zRangeByScore('pending_invoices', 0, thirtyDaysAgo);

            for (const id of oldInvoices) {
                await this.client.del(`invoice:${id}`);
                await this.client.zRem('pending_invoices', id);
            }

            console.log(`🧹 Limpiadas ${oldInvoices.length} facturas antiguas`);
            return true;

        } catch (error) {
            console.error('❌ Error limpiando facturas antiguas:', error.message);
            return false;
        }
    }

    /**
     * Fallback: Log a archivo local
     */
    logToFile(invoice, status, response) {
        const logEntry = {
            timestamp: new Date().toISOString(),
            invoice: invoice.referenciaProveedor,
            status: status,
            response: response,
            provider: invoice.proveedor,
            amount: invoice.importeTotalOrigen
        };

        console.log('📝 Log local:', JSON.stringify(logEntry, null, 2));
        
        // Aquí podrías escribir a un archivo de log
        // fs.appendFileSync('invoice-tracking.log', JSON.stringify(logEntry) + '\n');
        
        return true;
    }
}

// Instancia singleton
const invoiceTracker = new InvoiceTracker();

module.exports = { InvoiceTracker, invoiceTracker };
