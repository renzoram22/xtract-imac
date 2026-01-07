/**
 * Constantes para la API de IMAC
 * Valores numéricos que espera el sistema
 */

module.exports = {
    // Divisiones
    DIVISIONS: {
        PRINCIPAL: 1,
        SECUNDARIA: 2,
        TERCERA: 3
    },

    // Tipos de comprobante
    TIPOS: {
        FACTURA: 1,
        NOTA_CREDITO: 2,
        NOTA_DEBITO: 3,
        RECIBO: 4,
        REMITO: 5
    },

    // Monedas
    MONEDAS: {
        PESO_ARGENTINO: 1,    // ARS
        DOLAR_ESTADOUNIDENSE: 2, // USD
        EURO: 3,               // EUR
        REAL_BRASILENO: 4      // BRL
    },

    // Condiciones de pago
    CONDICIONES_PAGO: {
        CONTADO: 1,
        TREINTA_DIAS: 2,
        CUARENTA_Y_CINCO_DIAS: 3,
        SESENTA_DIAS: 4,
        NOVENTA_DIAS: 5
    },

    // Tipos de impuesto
    TIPOS_IMPUESTO: {
        IVA: 1,
        IIBB: 2,
        GANANCIAS: 3,
        IVA_RETENIDO: 4
    },

    // Cuentas contables
    CUENTAS: {
        PROVEEDORES: 4000000000,
        IVA_CREDITO_FISCAL: 4000000001,
        IVA_DEBITO_FISCAL: 4000000002,
        CAJA: 1000000000,
        BANCO: 1000000001
    },

    // Estados
    ESTADOS: {
        HABILITADO: true,
        DESHABILITADO: false
    },

    // Valores por defecto para campos requeridos
    DEFAULTS: {
        DIVISION: 1,
        TIPO: 1,
        MONEDA: 1,
        CONDICION_PAGO: 1,
        TIPO_IMPUESTO: 1,
        CUENTA_PROVEEDORES: 4000000000,
        ALICUOTA_IVA: 21,
        SIGNO: 1,
        COTIZACION: 1
    }
};

