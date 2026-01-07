// ============================================================================
// NODO 18: DESCARGAR PDF DESDE XTRACT Y SUBIRLO A IMAC
// Copiar y pegar este código completo en el nodo Code de n8n
// ============================================================================

const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Obtener los datos del input
const item = $input.item.json;

console.log('='.repeat(80));
console.log('📎 NODO 18: Descargar y Subir PDF');
console.log('='.repeat(80));
console.log(`📋 Factura Xtract ID: ${item.xtractId || 'N/A'}`);
console.log(`📋 IMAC ID: ${item.imacId || 'N/A'}`);
console.log(`📋 Document URL: ${item.documentUrl || 'N/A'}`);
console.log('='.repeat(80));

// Validar que tenemos los datos necesarios
if (!item.documentUrl || !item.imacId) {
    const errorMsg = !item.documentUrl ? 'No hay document_url' : 'No hay ID de IMAC';
    console.warn(`⚠️  ${errorMsg}. Saltando subida de adjunto.`);
    return {
        json: {
            ...item,
            attachmentUploaded: false,
            attachmentError: errorMsg
        }
    };
}

let tempFilePath = null;

try {
    console.log(`\n📥 Paso 1: Descargando PDF desde Xtract...`);
    console.log(`   URL: ${item.documentUrl}`);
    
    // 1. Descargar archivo desde Xtract (S3)
    const fileResponse = await axios.get(item.documentUrl, {
        responseType: 'stream',
        timeout: 60000 // 60 segundos
    });

    // 2. Crear archivo temporal
    const tempDir = os.tmpdir();
    const fileName = path.basename(new URL(item.documentUrl).pathname.split('?')[0]) || `attachment_${item.imacId}.pdf`;
    tempFilePath = path.join(tempDir, fileName);

    console.log(`   Archivo temporal: ${tempFilePath}`);

    // 3. Guardar archivo temporalmente
    const writer = fs.createWriteStream(tempFilePath);
    fileResponse.data.pipe(writer);

    await new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
    });

    const fileSize = fs.statSync(tempFilePath).size;
    console.log(`✅ PDF descargado exitosamente`);
    console.log(`   - Nombre: ${fileName}`);
    console.log(`   - Tamaño: ${fileSize} bytes (${(fileSize / 1024).toFixed(2)} KB)`);

    // 4. Crear FormData para subir a IMAC
    console.log(`\n📤 Paso 2: Subiendo PDF a IMAC...`);
    const formData = new FormData();
    formData.append('attachment', fs.createReadStream(tempFilePath));

    // 5. Construir URL de subida a IMAC
    const baseUrl = $env.IMAC_BASE_URL || 'http://200.45.235.114:9090';
    const uploadUrl = `${baseUrl}/api/requests/adjuntar/imac-comprobantes-proveedores/${item.imacId}?token=${$env.IMAC_API_TOKEN}`;

    console.log(`   URL: ${uploadUrl.replace($env.IMAC_API_TOKEN, 'TOKEN_HIDDEN')}`);
    console.log(`   IMAC ID: ${item.imacId}`);

    // 6. Subir archivo a IMAC
    const uploadResponse = await axios.post(uploadUrl, formData, {
        headers: {
            ...formData.getHeaders()
            // ⚠️ NO agregar Cookie ni Authorization - el token va en la URL
        },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        timeout: 120000 // 2 minutos para archivos grandes
    });

    // 7. Limpiar archivo temporal
    if (tempFilePath && fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
        console.log(`🗑️  Archivo temporal eliminado`);
    }

    const isSuccess = uploadResponse.status === 200 || uploadResponse.status === 201;

    if (isSuccess) {
        console.log(`✅ PDF subido exitosamente a IMAC`);
        console.log(`   - Estado HTTP: ${uploadResponse.status}`);
        if (uploadResponse.data) {
            console.log(`   - Respuesta: ${JSON.stringify(uploadResponse.data).substring(0, 200)}`);
        }
    } else {
        console.warn(`⚠️  PDF subido con estado inesperado: ${uploadResponse.status}`);
    }

    console.log('='.repeat(80));

    return {
        json: {
            ...item,
            attachmentUploaded: isSuccess,
            attachmentStatus: uploadResponse.status,
            attachmentResponse: uploadResponse.data,
            attachmentFileName: fileName,
            attachmentSize: fileSize
        }
    };

} catch (error) {
    // Limpiar archivo temporal en caso de error
    if (tempFilePath && fs.existsSync(tempFilePath)) {
        try {
            fs.unlinkSync(tempFilePath);
            console.log(`🗑️  Archivo temporal eliminado después del error`);
        } catch (e) {
            console.warn(`⚠️  No se pudo eliminar archivo temporal: ${e.message}`);
        }
    }

    const errorMessage = error.response?.data?.message || error.message || 'Error desconocido';
    const statusCode = error.response?.status;

    console.error(`\n❌ Error subiendo PDF a IMAC:`);
    console.error(`   - Error: ${errorMessage}`);
    if (statusCode) {
        console.error(`   - Estado HTTP: ${statusCode}`);
    }
    if (error.response?.data) {
        console.error(`   - Detalles: ${JSON.stringify(error.response.data).substring(0, 300)}`);
    }
    console.log('='.repeat(80));

    return {
        json: {
            ...item,
            attachmentUploaded: false,
            attachmentError: errorMessage,
            attachmentStatus: statusCode
        }
    };
}



