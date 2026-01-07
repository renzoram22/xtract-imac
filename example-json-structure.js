const { loadSentInvoices } = require('./test-single-invoice');

/**
 * Script para mostrar la estructura simplificada del JSON
 */
function showJsonStructure() {
    console.log('📋 Estructura del JSON de seguimiento de facturas\n');
    
    // Mostrar estructura de ejemplo
    const exampleStructure = [
        {
            "xtractId": "11358678",
            "imacId": "12345",
            "status": "PENDIENTE_VALIDACION",
            "timestamp": "2024-01-15T10:30:00.000Z",
            "lastVerified": null,
            "currentStatus": null
        },
        {
            "xtractId": "11358679",
            "imacId": "12346",
            "status": "PROCESADO",
            "timestamp": "2024-01-15T10:35:00.000Z",
            "lastVerified": "2024-01-15T11:00:00.000Z",
            "currentStatus": "APROBADO"
        },
        {
            "xtractId": "11358680",
            "imacId": "ERROR",
            "status": "ERROR_ENVIO",
            "timestamp": "2024-01-15T10:40:00.000Z",
            "lastVerified": null,
            "currentStatus": null
        }
    ];
    
    console.log('📊 Estructura de ejemplo:');
    console.log(JSON.stringify(exampleStructure, null, 2));
    
    console.log('\n🔍 Campos explicados:');
    console.log('• xtractId: ID de la factura en Xtract');
    console.log('• imacId: ID asignado por IMAC (o "ERROR" si falló)');
    console.log('• status: Estado inicial del envío');
    console.log('• timestamp: Fecha y hora del envío');
    console.log('• lastVerified: Última verificación (null si no se ha verificado)');
    console.log('• currentStatus: Estado actual en IMAC (null si no se ha verificado)');
    
    console.log('\n📈 Estados posibles:');
    console.log('• PENDIENTE_VALIDACION: Enviado, esperando validación');
    console.log('• PROCESADO: Procesado por IMAC');
    console.log('• ERROR_ENVIO: Error al enviar');
    console.log('• ERROR_VALIDACION: Error en validación de IMAC');
    console.log('• RECHAZADO: Rechazado por IMAC');
    console.log('• NO PROCESADO: No procesado por IMAC (no se actualiza en Xtract)');
    console.log('• ESTADO_DESCONOCIDO: Estado no reconocido');
    
    // Mostrar datos reales si existen
    const realData = loadSentInvoices();
    if (realData.length > 0) {
        console.log('\n📄 Datos reales actuales:');
        console.log(JSON.stringify(realData, null, 2));
    } else {
        console.log('\n📭 No hay datos reales aún. Ejecuta: node test-single-invoice.js 11358678');
    }
}

// Ejecutar
if (require.main === module) {
    showJsonStructure();
}

module.exports = {
    showJsonStructure
};

