// ============================================================================
// NODO 20.5: PREPARAR DATOS PARA DATATABLE (Solo Facturas Exitosas)
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

// Obtener los datos del input
const item = $input.item.json;

console.log('='.repeat(80));
console.log('💾 NODO 20.5: Preparar Datos para DataTable');
console.log('='.repeat(80));
console.log(`📋 Xtract ID: ${item.xtractId || 'N/A'}`);
console.log(`📋 IMAC ID: ${item.imacId || 'N/A'}`);
console.log(`📋 Status: ${item.status || 'N/A'}`);
console.log(`📋 Attachment Uploaded: ${item.attachmentUploaded || false}`);
console.log(`📋 Enabled: ${item.enabled || false}`);
console.log('='.repeat(80));

// Solo guardar si el envío fue exitoso (tiene imacId y status es 'sent')
if (item.status === 'sent' && item.imacId && item.xtractId) {
    // Determinar el estado final
    let finalStatus = 'sent';
    if (item.enabled) {
        finalStatus = 'completed';
    } else if (item.attachmentUploaded) {
        finalStatus = 'sent_with_attachment';
    }

    console.log(`✅ Factura exitosa - Preparando para guardar en DataTable`);
    console.log(`   - Estado final: ${finalStatus}`);
    console.log(`   - Xtract ID: ${item.xtractId}`);
    console.log(`   - IMAC ID: ${item.imacId}`);

    return {
        json: {
            xtractId: item.xtractId,
            xtractNumber: item.xtractNumber || item.xtractId,
            imacId: item.imacId,
            status: finalStatus,
            attachmentUploaded: item.attachmentUploaded || false,
            enabled: item.enabled || false,
            timestamp: item.timestamp || new Date().toISOString(),
            xtractUpdated: item.xtractUpdated || false,
            xtractUpdateTimestamp: item.xtractUpdateTimestamp || null
        }
    };
} else {
    // Si no es exitoso, no guardar en este DataTable
    const reason = item.status !== 'sent' ? 'Envío no exitoso' : 
                   !item.imacId ? 'Sin IMAC ID' : 
                   !item.xtractId ? 'Sin Xtract ID' : 'Desconocido';
    
    console.warn(`⚠️  Saltando guardado en DataTable: ${reason}`);
    console.log(`   - Status: ${item.status || 'N/A'}`);
    console.log(`   - IMAC ID: ${item.imacId || 'N/A'}`);
    console.log(`   - Xtract ID: ${item.xtractId || 'N/A'}`);
    
    return {
        json: {
            __skipSave: true,
            reason: reason,
            xtractId: item.xtractId || null,
            imacId: item.imacId || null,
            status: item.status || 'unknown'
        }
    };
}



