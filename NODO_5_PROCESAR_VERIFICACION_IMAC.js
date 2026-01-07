// ============================================================================
// NODO 5: PROCESAR RESPUESTA DE VERIFICACIÓN DE IMAC
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// Obtener el item del input
const item = $input.item.json;

console.log('='.repeat(80));
console.log('🔍 NODO 5: Procesar Respuesta de Verificación');
console.log('='.repeat(80));

// El HTTP Request puede devolver la respuesta en diferentes formatos
// Intentar obtener desde diferentes ubicaciones
let verificationResponse;
let originalItem;

// Si viene del HTTP Request directamente, puede estar en el body
if (item.body) {
    verificationResponse = item.body;
    // Intentar obtener el item original desde el nodo anterior
    try {
        originalItem = $('Obtener Facturas del DataTable').item.json;
    } catch (e) {
        originalItem = item;
    }
} else if (item.response) {
    verificationResponse = item.response;
    originalItem = item;
} else {
    // La respuesta puede estar directamente en el item
    verificationResponse = item;
    originalItem = item;
}

// Extraer el estado del resultado
let status = 'UNKNOWN';
let message = null;

// El formato de respuesta de IMAC es:
// {
//   "resultado": [
//     {
//       "estado": "Ingresado",
//       "": "mensaje opcional"
//     }
//   ]
// }
if (verificationResponse?.resultado && Array.isArray(verificationResponse.resultado) && verificationResponse.resultado.length > 0) {
    const result = verificationResponse.resultado[0];
    status = result.estado || 'UNKNOWN';
    message = result[''] || result.mensaje || result.message || null;
} else if (verificationResponse?.estado) {
    status = verificationResponse.estado;
    message = verificationResponse.mensaje || verificationResponse.message || null;
} else if (verificationResponse?.status) {
    status = verificationResponse.status;
    message = verificationResponse.message || null;
}

// Normalizar el estado
status = String(status).trim();

console.log(`📋 Xtract ID: ${originalItem.xtractId || 'N/A'}`);
console.log(`📋 IMAC ID: ${originalItem.imacId || 'N/A'}`);
console.log(`📊 Estado en IMAC: ${status}`);
if (message) {
    console.log(`📝 Mensaje: ${message}`);
}

// Determinar si necesita actualizar Xtract
// Solo actualizar si:
// 1. El estado es "Ingresado"
// 2. El status actual no es "completed"
const needsXtractUpdate = status === 'Ingresado' && 
                          originalItem.status !== 'completed' && 
                          originalItem.status !== 'Ingresado';

console.log(`🔄 ¿Necesita actualizar Xtract?: ${needsXtractUpdate}`);
if (needsXtractUpdate) {
    console.log(`   → Estado actual en DataTable: ${originalItem.status || 'N/A'}`);
    console.log(`   → Nuevo estado en IMAC: ${status}`);
}

console.log('='.repeat(80));

// Preparar el objeto de salida
const output = {
    ...originalItem, // Preservar todos los datos originales del DataTable
    imacStatus: status,
    imacMessage: message,
    lastVerified: new Date().toISOString(),
    needsXtractUpdate: needsXtractUpdate,
    verificationResponse: verificationResponse
};

// Si el estado es "Ingresado" y no estaba completado, actualizar el status local
if (status === 'Ingresado' && originalItem.status !== 'completed') {
    output.status = 'completed';
}

return {
    json: output
};



