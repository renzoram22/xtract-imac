/**
 * Script de prueba para verificar el endpoint de IMAC con el token nuevo
 * 
 * Ejecutar con: node test-imac-endpoint.js
 */

const axios = require('axios');
const config = require('./config');

async function testImacEndpoint() {
    console.log('🧪 Prueba del endpoint de IMAC\n');
    console.log('='.repeat(80));
    
    const endpoint = config.targetApi.url;
    const token = config.targetApi.token;
    const urlConToken = `${endpoint}?token=${token}`;
    
    console.log('📋 Configuración:');
    console.log(`   - Endpoint: ${endpoint}`);
    console.log(`   - Token: ${token}`);
    console.log(`   - URL completa: ${urlConToken}`);
    console.log('='.repeat(80));
    
    // Objeto de prueba mínimo para IMAC
    const testData = {
        habilitado: "1",
        division: "11",
        tipo: "FC",
        proveedor: "1",
        moneda: "PS",
        condicionDePago: "15",
        descripcion: "Test",
        signo: "1",
        cotizacion: 1,
        referenciaProveedor: "TEST001",
        fecha: "20240101",
        fechaProveedor: "20240101",
        fechaRecepcion: "20240101",
        fechaDeAlta: "20240101",
        calculaImportesMonedaLocal: "0",
        origen: "1",
        importeSinImpuestosOrigen: "100.00",
        importeSinImpuestosLocal: "100.00",
        importeTotalOrigen: "121.00",
        importeTotalLocal: "121.00",
        impresoFiscal: 0,
        contrapartidas: [{
            cuentaContable: "53310",
            signo: "D",
            importeLocal: "100.00",
            importeOrigen: "100.00",
            descripcion: "Test",
            maestro: "CCO",
            instancia: "3"
        }],
        impuestos: []
    };
    
    console.log('\n📡 Método 1: Token en query string (método actual)');
    try {
        const response1 = await axios.post(urlConToken, testData, {
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: 30000
        });
        
        console.log('✅ Éxito con token en query string');
        console.log('📊 Respuesta:', JSON.stringify(response1.data, null, 2));
        
    } catch (error1) {
        console.log('❌ Error con token en query string');
        console.log(`   Status: ${error1.response?.status || 'N/A'}`);
        console.log(`   Message: ${error1.message}`);
        if (error1.response?.data) {
            console.log(`   Response Data:`, JSON.stringify(error1.response.data, null, 2));
        }
        
        // Intentar con token en header Authorization
        console.log('\n📡 Método 2: Token en header Authorization');
        try {
            const response2 = await axios.post(endpoint, testData, {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                params: {
                    token: token
                },
                timeout: 30000
            });
            
            console.log('✅ Éxito con token en header Authorization');
            console.log('📊 Respuesta:', JSON.stringify(response2.data, null, 2));
            
        } catch (error2) {
            console.log('❌ Error con token en header Authorization');
            console.log(`   Status: ${error2.response?.status || 'N/A'}`);
            console.log(`   Message: ${error2.message}`);
            if (error2.response?.data) {
                console.log(`   Response Data:`, JSON.stringify(error2.response.data, null, 2));
            }
            
            // Intentar solo con query string pero sin Bearer
            console.log('\n📡 Método 3: Token solo en query string (sin header)');
            try {
                const response3 = await axios.post(urlConToken, testData, {
                    timeout: 30000
                });
                
                console.log('✅ Éxito con token solo en query string');
                console.log('📊 Respuesta:', JSON.stringify(response3.data, null, 2));
                
            } catch (error3) {
                console.log('❌ Error con token solo en query string');
                console.log(`   Status: ${error3.response?.status || 'N/A'}`);
                console.log(`   Message: ${error3.message}`);
                if (error3.response?.data) {
                    console.log(`   Response Data:`, JSON.stringify(error3.response.data, null, 2));
                }
            }
        }
    }
    
    console.log('\n' + '='.repeat(80));
    console.log('💡 Nota: Este es un test con datos de prueba. El error 401 puede indicar:');
    console.log('   1. Token incorrecto o expirado');
    console.log('   2. Formato de autenticación incorrecto');
    console.log('   3. El endpoint requiere autenticación diferente');
    console.log('='.repeat(80));
}

// Ejecutar si se llama directamente
if (require.main === module) {
    testImacEndpoint()
        .then(() => {
            console.log('\n✅ Prueba completada');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { testImacEndpoint };








