// ============================================================================
// NODO 13: MAPEAR IMPUESTOS - VERSIÓN CON JSON HARDCODEADO
// ============================================================================

// JSON hardcodeado de mapeo de impuestos
const TAX_MAPPING = {
    "iva_025": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "2.5"
    },
    "iva_105": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "P10"
    },
    "iva_21": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "P21"
    },
    "iva_27": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "P27"
    },
    "iva_05": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "P5"
    },
    "percepciones_iibb_caba": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "2.7"
    },
    "percepciones_iibb": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "BAI"
    },
    "percepciones_iibb_bs_as": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "BAI"
    },
    "percepciones_iibb_cordoba": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "IC3"
    },
    "percepciones_iibb_mendoza": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "MZA"
    },
    "percepcion_iibb_arba": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "BAP"
    },
    "percepciones_iibb_entre_rios": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "ENT"
    },
    "percepciones_iibb_corrientes": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "CTE"
    },
    "percepciones_iibb_tucuman": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "T16"
    },
    "percepciones_iibb_neuquen": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "NEU"
    },
    "percepciones_iibb_catamarca": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "CAT"
    },
    "iva_3": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "P3"
    },
    "percepciones_iibb_jujuy": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "JUJ"
    },
    "percepciones_iibb_la_pampa": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PAM"
    },
    "percepciones_iibb_chubut": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PCH"
    },
    "percepciones_iibb_chaco": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PCZ"
    },
    "percepciones_iibb_misiones": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PMI"
    },
    "Percep IB RIO NEGRO": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PRN"
    },
    "percepciones_iibb_salta": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PSA"
    },
    "percepciones_iibb_santa_fe": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PSF"
    },
    "percepciones_iibb_san_luis": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PSL"
    },
    "percepcion_impuesto_a_las_ganancias": {
        "IMPE_IMPUESTO": "PGS",
        "CIMP_CATEGORIA_IMP": "PA1"
    },
    "Percp IVA 3%": {
        "IMPE_IMPUESTO": "PIP",
        "CIMP_CATEGORIA_IMP": "IP3"
    },
    "percepciones_iibb_formosa": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PFO"
    },
    "percepcion_iva_rg_2048": {
        "IMPE_IMPUESTO": "IVP",
        "CIMP_CATEGORIA_IMP": "2.5"
    },
    "percepcion_pip_ip1": {
        "IMPE_IMPUESTO": "PIP",
        "CIMP_CATEGORIA_IMP": "IP1"
    },
    "percepciones_rio_negro": {
        "IMPE_IMPUESTO": "PBP",
        "CIMP_CATEGORIA_IMP": "PRN"
    }
};

/**
 * Obtiene cotización (tipo de cambio)
 */
function getExchangeRate(invoice) {
    const currency = invoice.currency?.toUpperCase();
    if (currency === 'ARS') return 1;
    const tipoDeCambio = parseFloat(invoice.extras?.tipo_de_cambio || 1);
    return tipoDeCambio > 0 ? tipoDeCambio : 1;
}

/**
 * Mapea impuestos de Xtract a formato IMAC
 * Retorna: { impuestos: Array, impuestosNoMapeados: Array }
 */
function mapImpuestos(invoice, taxMapping) {
    const impuestos = [];
    const impuestosNoMapeados = [];

    if (!invoice.taxes || !Array.isArray(invoice.taxes)) {
        return { impuestos, impuestosNoMapeados };
    }

    let subtotalSinIva = parseFloat(invoice.extras?.subtotal_sin_iva || 0);
    
    if (subtotalSinIva === 0 && invoice.products && Array.isArray(invoice.products)) {
        subtotalSinIva = invoice.products.reduce((sum, product) => {
            return sum + parseFloat(product.amount || 0);
        }, 0);
    }

    invoice.taxes.forEach(tax => {
        // Ignorar impuestos internos
        if (tax.key === 'impuestos_internos') {
            console.log(`ℹ️  Ignorando impuesto interno: ${tax.key}`);
            return;
        }
        
        const impuestoAmount = parseFloat(tax.amount || 0);
        
        let tasa = 0;
        if (subtotalSinIva > 0 && impuestoAmount > 0) {
            tasa = Math.round((impuestoAmount / subtotalSinIva) * 10000) / 100;
        }

        // Buscar en el mapeo (case-sensitive primero, luego case-insensitive)
        let taxMappingData = taxMapping[tax.key];
        
        // Si no se encuentra, intentar búsqueda case-insensitive
        if (!taxMappingData) {
            const taxKeyLower = tax.key.toLowerCase();
            for (const [key, value] of Object.entries(taxMapping)) {
                if (key.toLowerCase() === taxKeyLower) {
                    taxMappingData = value;
                    console.log(`⚠️  Mapeo encontrado con búsqueda case-insensitive: "${tax.key}" -> "${key}"`);
                    break;
                }
            }
        }
        
        if (taxMappingData) {
            console.log(`✅ Mapeando impuesto: "${tax.key}" -> ${taxMappingData.IMPE_IMPUESTO} (${taxMappingData.CIMP_CATEGORIA_IMP})`);
            const currency = invoice.currency?.toUpperCase();
            const isDollarInvoice = currency === 'USD';
            const tipoDeCambio = isDollarInvoice ? parseFloat(invoice.extras?.tipo_de_cambio || 1000) : 1;
            
            const importeGravadoLocal = subtotalSinIva * tipoDeCambio;
            const impuestoLocal = impuestoAmount * tipoDeCambio;
            
            impuestos.push({
                impuesto: taxMappingData.IMPE_IMPUESTO,
                categoria: taxMappingData.CIMP_CATEGORIA_IMP,
                importeGravadoOrigen: subtotalSinIva.toFixed(2),
                importeGravadoLocal: importeGravadoLocal.toFixed(2),
                impuestoOrigen: impuestoAmount.toFixed(2),
                impuestoLocal: impuestoLocal.toFixed(2),
                factor: 1,
                tasa: tasa
            });
        } else {
            console.warn(`❌ NO se encontró mapeo para: "${tax.key}"`);
            console.warn(`   Claves disponibles en mapeo:`, Object.keys(taxMapping).join(', '));
            impuestosNoMapeados.push({
                key: tax.key,
                amount: impuestoAmount,
                tasa: tasa
            });
        }
    });

    return { impuestos, impuestosNoMapeados };
}

// ============================================================================
// CÓDIGO PRINCIPAL
// ============================================================================

// Obtener la factura del input
const invoice = $input.item.json || $json;

console.log('='.repeat(80));
console.log('🔍 NODO 13: Mapear Impuestos');
console.log('='.repeat(80));
console.log(`📋 Factura ID: ${invoice.id || invoice.number || 'N/A'}`);
console.log(`📊 Impuestos en factura: ${invoice.taxes?.length || 0}`);
console.log(`📋 Claves de impuestos: ${invoice.taxes?.map(t => t.key).join(', ') || 'N/A'}`);
console.log('='.repeat(80));

// Usar el mapeo hardcodeado directamente
console.log(`📊 Total de mapeos disponibles: ${Object.keys(TAX_MAPPING).length}`);
console.log(`📋 Claves disponibles: ${Object.keys(TAX_MAPPING).join(', ')}`);

// Mapear impuestos
const taxMappingResult = mapImpuestos(invoice, TAX_MAPPING);

console.log('='.repeat(80));
console.log('📊 RESULTADO DEL MAPEO:');
console.log(`   ✅ Impuestos mapeados: ${taxMappingResult.impuestos.length}`);
console.log(`   ❌ Impuestos NO mapeados: ${taxMappingResult.impuestosNoMapeados.length}`);
if (taxMappingResult.impuestosNoMapeados.length > 0) {
    console.log('   Impuestos no mapeados:');
    taxMappingResult.impuestosNoMapeados.forEach(tax => {
        console.log(`      - ${tax.key}: $${tax.amount} (${tax.tasa}%)`);
    });
}
console.log('='.repeat(80));

// Retornar resultado con impuestos mapeados y no mapeados
return {
    json: {
        ...invoice,
        __impuestos: taxMappingResult.impuestos,
        __impuestosNoMapeados: taxMappingResult.impuestosNoMapeados
    }
};

