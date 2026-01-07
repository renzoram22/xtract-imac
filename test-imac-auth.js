/**
 * Script de prueba para verificar la autenticación con IMAC
 * Compara lo que se envía desde Node.js con lo que funciona en Postman
 */

const axios = require('axios');
const config = require('./config');

async function testImacAuth() {
    console.log('🧪 Prueba de autenticación con IMAC\n');
    console.log('='.repeat(80));
    
    // Datos de prueba (igual que en Postman)
    const testData = {
        "habilitado": "0",
        "division": "3",
        "tipo": "FCP",
        "proveedor": "2097",
        "moneda": "PS",
        "condicionDePago": "15",
        "descripcion": "https://platform.xtract.app/invoices/11697190",
        "signo": "H",
        "cotizacion": 1,
        "referenciaProveedor": "A000200001410",
        "fecha": "20251229",
        "fechaProveedor": "20251229",
        "fechaRecepcion": "20251229",
        "fechaDeAlta": "20251229",
        "calculaImportesMonedaLocal": "0",
        "origen": "1",
        "importeSinImpuestosOrigen": 250000,
        "importeSinImpuestosLocal": 250000,
        "importeTotalOrigen": 302500,
        "importeTotalLocal": 302500,
        "impresoFiscal": 0,
        "numeroCAI": "75520674115041",
        "fechaVencimientoCAI": "20260108",
        "contrapartidas": [
            {
                "cuentaContable": "52106",
                "signo": "D",
                "importeLocal": "250000.00",
                "importeOrigen": "250000.00",
                "descripcion": "Remitos R pto vta 0003 por cua",
                "maestro": "CCO",
                "instancia": "2"
            }
        ],
        "impuestos": [
            {
                "impuesto": "IVP",
                "categoria": "P21",
                "importeGravadoOrigen": 250000,
                "importeGravadoLocal": 250000,
                "impuestoOrigen": 52500,
                "impuestoLocal": 52500,
                "factor": 1,
                "tasa": 21
            }
        ]
    };
    
    const url = `${config.targetApi.url}?token=${config.targetApi.token}`;
    const csrfToken = config.targetApi.csrfToken;
    
    console.log('📋 Configuración:');
    console.log(`   - URL: ${url}`);
    console.log(`   - Token: ${config.targetApi.token}`);
    console.log(`   - CSRF Token: ${csrfToken}`);
    console.log('='.repeat(80));
    
    // Método 1: Igual que en Postman (con Cookie header)
    console.log('\n📡 Método 1: Con header Cookie (igual que Postman)');
    try {
        const response1 = await axios.post(url, testData, {
            headers: {
                'Content-Type': 'application/json',
                'Cookie': `csrfToken=${csrfToken}`
            },
            timeout: 30000
        });
        
        console.log('✅ Éxito con header Cookie');
        console.log(`   Status: ${response1.status}`);
        console.log('📊 Respuesta:', JSON.stringify(response1.data, null, 2));
        
    } catch (error1) {
        console.log('❌ Error con header Cookie');
        console.log(`   Status: ${error1.response?.status || 'N/A'}`);
        console.log(`   Message: ${error1.message}`);
        if (error1.response?.data) {
            console.log(`   Response Data:`, JSON.stringify(error1.response.data, null, 2));
        }
        if (error1.response?.headers) {
            console.log(`   Response Headers:`, JSON.stringify(error1.response.headers, null, 2));
        }
        
        // Método 2: Intentar con el token URL-encoded de manera diferente
        console.log('\n📡 Método 2: Con Cookie usando decodeURIComponent');
        try {
            const decodedCsrf = decodeURIComponent(csrfToken);
            const response2 = await axios.post(url, testData, {
                headers: {
                    'Content-Type': 'application/json',
                    'Cookie': `csrfToken=${decodedCsrf}`
                },
                timeout: 30000
            });
            
            console.log('✅ Éxito con Cookie decodificado');
            console.log(`   Status: ${response2.status}`);
            console.log('📊 Respuesta:', JSON.stringify(response2.data, null, 2));
            
        } catch (error2) {
            console.log('❌ Error con Cookie decodificado');
            console.log(`   Status: ${error2.response?.status || 'N/A'}`);
            console.log(`   Message: ${error2.message}`);
            if (error2.response?.data) {
                console.log(`   Response Data:`, JSON.stringify(error2.response.data, null, 2));
            }
            
            // Método 3: Sin Cookie, solo token en query string
            console.log('\n📡 Método 3: Sin Cookie, solo token en query string');
            try {
                const response3 = await axios.post(url, testData, {
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    timeout: 30000
                });
                
                console.log('✅ Éxito sin Cookie');
                console.log(`   Status: ${response3.status}`);
                console.log('📊 Respuesta:', JSON.stringify(response3.data, null, 2));
                
            } catch (error3) {
                console.log('❌ Error sin Cookie');
                console.log(`   Status: ${error3.response?.status || 'N/A'}`);
                console.log(`   Message: ${error3.message}`);
                if (error3.response?.data) {
                    console.log(`   Response Data:`, JSON.stringify(error3.response.data, null, 2));
                }
            }
        }
    }
    
    console.log('\n' + '='.repeat(80));
    console.log('💡 Notas:');
    console.log('   - Si el método 1 falla pero Postman funciona, puede ser:');
    console.log('     1. El csrfToken está expirado o es diferente');
    console.log('     2. Postman está usando cookies de sesión automáticas');
    console.log('     3. El formato del header Cookie es diferente');
    console.log('='.repeat(80));
}

// Ejecutar si se llama directamente
if (require.main === module) {
    testImacAuth()
        .then(() => {
            console.log('\n✅ Prueba completada');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { testImacAuth };








