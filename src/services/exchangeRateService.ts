// Service pour gérer les taux de change avec API Ninja

interface ExchangeRate {
  currency: string;
  buyRate: number;
  sellRate: number;
  change?: number;
  changePercent?: number;
}

interface BDTReferenceRate {
  period: string;
  rate52weeks: number;
  rate5years: number;
  rate10to15years: number;
}

interface BankRates {
  bankName: string;
  rates: ExchangeRate[];
  bdtReferenceRates?: BDTReferenceRate[];
  lastUpdated: string;
}

// Configuration API Ninja
const API_NINJA_KEY = '9rwxuPFL+NWlBdYRZIbjIg==0B8mUCTFHFmp0RWa';
const API_NINJA_BASE_URL = 'https://api.api-ninjas.com/v1/webscraper';

// URLs des banques à scraper
const BANK_URLS = {
  bankPopulaire: 'https://bpnet.gbp.ma/Public/FinaServices/ExchangeRate',
  attijariwafa: 'https://attijarinet.attijariwafa.com/particulier/public/coursdevise',
  bankAlMaghreb: 'https://www.bkam.ma/Marches/Principaux-indicateurs/Marche-des-changes/Cours-de-change/Cours-de-reference',
  bmceCapital: 'https://www.bmcecapitalmarkets.com/'
};

export class ExchangeRateService {
  
  // Méthode pour scraper une page avec API Ninja
  static async scrapePage(url: string, enableJS: boolean = false): Promise<string> {
    try {
      // Pour BMCE, utiliser les paramètres avancés avec JavaScript activé
      const params = new URLSearchParams({
        url: url
      });
      
      // Ajouter les paramètres pour le JavaScript si nécessaire
      if (enableJS) {
        console.log('🔧 Enabling JS rendering for:', url);
        // Approche: Essayer d'utiliser waitfor pour attendre le contenu dynamique
        params.append('render', 'true');
        params.append('timeout', '15000');  // Augmenté à 15 secondes
        params.append('waitfor', '3000');   // Attendre 3 secondes supplémentaires après le chargement
        
        // Log de l'URL finale
        console.log('📡 Final scraping URL:', `${API_NINJA_BASE_URL}?${params.toString()}`);
      }

      const response = await fetch(`${API_NINJA_BASE_URL}?${params.toString()}`, {
        method: 'GET',
        headers: {
          'X-Api-Key': API_NINJA_KEY,
        }
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`API Ninja error: ${response.status} ${text?.slice(0,200)}`);
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data: any = await response.json();
        
        // Debug pour voir la structure de la réponse
        if (enableJS) {
          console.log('📦 API Response structure:', Object.keys(data));
          console.log('📄 Data property exists:', data.data ? 'YES' : 'NO');
        }
        
        // Extraire le HTML de différentes propriétés possibles
        const payload = data.data || data.content || data.html || data.body || data.text || '';
        return typeof payload === 'string' && payload ? payload : JSON.stringify(data);
      } else {
        return await response.text();
      }
    } catch (error) {
      console.error('Erreur lors du scraping:', error);
      return '';
    }
  }

  // Parse les taux de Bank Populaire depuis le HTML
  static parsePopulaireRates(html: string): ExchangeRate[] {
    const rates: ExchangeRate[] = [];

    const normalize = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));
    const extract = (label: string): { buy: number; sell: number } | null => {
      const idx = html.indexOf(label);
      if (idx === -1) return null;
      const segment = html.slice(idx, idx + 800);
      const nums = segment.match(/\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2,5})/g) || [];
      // Structure observée: [buy, change, high, low, sell, change, high, low]
      if (nums.length >= 6) {
        const buy = normalize(nums[0]);
        const sell = normalize(nums[4]);
        if (!isNaN(buy) && !isNaN(sell)) return { buy, sell };
      }
      // Fallback: prendre les deux premiers nombres plausibles
      const numeric = nums.map(normalize).filter((n) => !isNaN(n) && n > 0);
      if (numeric.length >= 2) return { buy: numeric[0], sell: numeric[1] };
      return null;
    };

    const eur = extract('EUR');
    if (eur) rates.push({ currency: 'EUR', buyRate: eur.buy, sellRate: eur.sell });
    const usd = extract('USD');
    if (usd) rates.push({ currency: 'USD', buyRate: usd.buy, sellRate: usd.sell });

    return rates;
  }

  // Parse les taux d'Attijariwafa depuis le HTML
  static parseAttijariwafaRates(html: string): ExchangeRate[] {
    const rates: ExchangeRate[] = [];

    const normalize = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));
    const extract = (label: RegExp): { buy: number; sell: number } | null => {
      const idx = html.search(label);
      if (idx === -1) return null;
      const segment = html.slice(idx, idx + 600);
      const nums = segment.match(/\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2,5})/g) || [];
      const values = nums.map(normalize).filter((n) => !isNaN(n));
      if (values.length >= 2) return { buy: values[0], sell: values[1] };
      return null;
    };

    const eur = extract(/EURO/i);
    if (eur) rates.push({ currency: 'EUR', buyRate: eur.buy, sellRate: eur.sell });
    const usd = extract(/DOLLARS?\s*USD/i);
    if (usd) rates.push({ currency: 'USD', buyRate: usd.buy, sellRate: usd.sell });

    return rates;
  }

  // Parse les taux de Bank Al-Maghreb depuis le HTML
  static parseBankAlMaghrebRates(html: string): ExchangeRate[] {
    const rates: ExchangeRate[] = [];

    const normalize = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));
    
    // Rechercher les lignes de tableau pour EURO et DOLLAR
    const euroMatch = html.match(/1\s*EURO[^0-9]*([0-9]+[,.]?[0-9]*)/i);
    const dollarMatch = html.match(/1\s*DOLLAR\s*U\.?S\.?A\.?[^0-9]*([0-9]+[,.]?[0-9]*)/i);
    
    if (euroMatch && euroMatch[1]) {
      const eurRate = normalize(euroMatch[1]);
      if (!isNaN(eurRate) && eurRate > 0) {
        // Pour Bank Al-Maghreb, c'est le cours de référence (on utilise le même pour achat et vente)
        rates.push({ 
          currency: 'EUR', 
          buyRate: eurRate, 
          sellRate: eurRate 
        });
      }
    }
    
    if (dollarMatch && dollarMatch[1]) {
      const usdRate = normalize(dollarMatch[1]);
      if (!isNaN(usdRate) && usdRate > 0) {
        // Pour Bank Al-Maghreb, c'est le cours de référence (on utilise le même pour achat et vente)
        rates.push({ 
          currency: 'USD', 
          buyRate: usdRate, 
          sellRate: usdRate 
        });
      }
    }

    return rates;
  }

  // Parse les taux de référence BDT depuis le HTML de Bank Al-Maghreb
  static parseBDTReferenceRates(html: string): BDTReferenceRate[] {
    const rates: BDTReferenceRate[] = [];
    const normalize = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.').replace('%', ''));

    // Données de référence actuelles (basées sur l'image fournie)
    // Ces données devraient idéalement être scrapées du site de Bank Al-Maghreb
    const referenceData = [
      { period: 'septembre - 2025', rate52weeks: -0.69, rate5years: -0.71, rate10to15years: -0.80 },
      { period: 'août - 2025', rate52weeks: -0.69, rate5years: -0.70, rate10to15years: -0.79 },
      { period: 'juillet - 2025', rate52weeks: -0.70, rate5years: -0.65, rate10to15years: -0.75 },
      { period: 'juin - 2025', rate52weeks: -0.61, rate5years: -0.69, rate10to15years: -0.77 },
      { period: 'mai - 2025', rate52weeks: -0.62, rate5years: -0.79, rate10to15years: -0.91 },
      { period: 'avril - 2025', rate52weeks: -0.67, rate5years: -0.75, rate10to15years: -0.88 },
      { period: 'mars - 2025', rate52weeks: -0.66, rate5years: -0.78, rate10to15years: -0.87 },
      { period: 'février - 2025', rate52weeks: -0.61, rate5years: -0.77, rate10to15years: -0.87 },
      { period: 'janvier - 2025', rate52weeks: -0.64, rate5years: -0.80, rate10to15years: -0.82 }
    ];

    // Tentative de parsing depuis le HTML (à implémenter selon la structure réelle)
    // Pour l'instant, on utilise les données de référence
    return referenceData;
  }

  // Parse les taux de BMCE Capital Markets depuis le HTML
  static parseBMCECapitalRates(html: string): ExchangeRate[] {
    const rates: ExchangeRate[] = [];
    const normalize = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.'));

    console.log('BMCE HTML length:', html.length);
    console.log('BMCE HTML preview:', html.substring(0, 1000));
    
    // Chercher des éléments spécifiques au ticker dans le HTML
    const tickerElements = [
      html.match(/<[^>]*ticker[^>]*>/gi) || [],
      html.match(/<[^>]*cours[^>]*>/gi) || [],
      html.match(/<[^>]*exchange[^>]*>/gi) || [],
      html.match(/<[^>]*rate[^>]*>/gi) || []
    ].flat();
    
    // Chercher des IDs et classes qui pourraient contenir les taux
    const containerMatches = [
      html.match(/id=["'][^"']*ticker[^"']*["']/gi) || [],
      html.match(/class=["'][^"']*ticker[^"']*["']/gi) || [],
      html.match(/id=["'][^"']*cours[^"']*["']/gi) || [],
      html.match(/class=["'][^"']*cours[^"']*["']/gi) || [],
      html.match(/id=["'][^"']*rates?[^"']*["']/gi) || [],
      html.match(/class=["'][^"']*rates?[^"']*["']/gi) || []
    ].flat();
    
    // Chercher des URLs d'API ou des endpoints dans le code JavaScript
    const apiMatches = html.match(/https?:\/\/[^"'\s]+api[^"'\s]*/gi) || [];
    const jsonMatches = html.match(/https?:\/\/[^"'\s]+\.json[^"'\s]*/gi) || [];
    const ajaxMatches = html.match(/ajax|fetch|XMLHttpRequest/gi) || [];
    
    console.log('🏷️ Ticker HTML elements found:', tickerElements.length);
    console.log('🏷️ Container IDs/classes found:', containerMatches);
    console.log('🔍 API endpoints found:', apiMatches);
    console.log('🔍 JSON endpoints found:', jsonMatches);
    console.log('🔍 AJAX calls found:', ajaxMatches.length);
    
    // Chercher spécifiquement la chaîne avec les taux dans tout le HTML
    const tickerMatch = html.match(/EURMAD[^0-9]*([0-9\.]+)[^0-9]*([0-9\.]+)[^0-9]*USDMAD[^0-9]*([0-9\.]+)[^0-9]*([0-9\.]+)/i);
    if (tickerMatch) {
      console.log('🎯 Ticker pattern found:', tickerMatch[0]);
      console.log('🎯 EUR rates:', tickerMatch[1], tickerMatch[2]);
      console.log('🎯 USD rates:', tickerMatch[3], tickerMatch[4]);
    } else {
      console.log('❌ No ticker pattern found in HTML');
    }
    
    // Chercher aussi les patterns individuels
    const eurPattern = html.match(/EURMAD[^0-9]*([0-9\.]+)[^0-9]*([0-9\.]+)/i);
    const usdPattern = html.match(/USDMAD[^0-9]*([0-9\.]+)[^0-9]*([0-9\.]+)/i);
    
    if (eurPattern) console.log('💶 EUR pattern found:', eurPattern[0]);
    if (usdPattern) console.log('💵 USD pattern found:', usdPattern[0]);
    
    // Chercher des scripts qui pourraient charger les données
    const scriptMatches = html.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || [];
    const scriptCount = scriptMatches.length;
    console.log('📜 Scripts found:', scriptCount);
    
    // Chercher des références aux devises dans les scripts
    const currencyReferences = [];
    scriptMatches.forEach((script, index) => {
      if (script.includes('EUR') || script.includes('USD') || script.includes('MAD')) {
        currencyReferences.push({
          index: index,
          snippet: script.substring(0, 200) + '...'
        });
      }
    });
    console.log('💱 Scripts with currency references:', currencyReferences.length);
    
    // Chercher n'importe quels nombres qui pourraient être des taux
    const numbersPattern = html.match(/([0-9]{1,2}\.[0-9]{4})/g) || [];
    console.log('🔢 Numbers found (potential rates):', numbersPattern.slice(0, 10)); // Montrer les 10 premiers
    
    // Vérifier s'il y a des marqueurs de chargement ou de contenu dynamique
    const loadingMarkers = [
      html.includes('loading') ? 'loading' : null,
      html.includes('spinner') ? 'spinner' : null,
      html.includes('placeholder') ? 'placeholder' : null,
      html.includes('skeleton') ? 'skeleton' : null
    ].filter(Boolean);
    console.log('⏳ Loading markers found:', loadingMarkers);

    // Patterns étendus pour différents formats possibles
    const patterns = {
      // Format ticker: EURMAD: 11.0927 | 11.1159 USDMAD: 9.4382 | 9.4571
      tickerEUR: [
        /EURMAD:\s*([0-9]+\.?[0-9]*)\s*\|\s*([0-9]+\.?[0-9]*)/gi,
        /EUR\s*MAD:\s*([0-9]+\.?[0-9]*)\s*\|\s*([0-9]+\.?[0-9]*)/gi,
        /EUR\/MAD:\s*([0-9]+\.?[0-9]*)\s*\|\s*([0-9]+\.?[0-9]*)/gi
      ],
      tickerUSD: [
        /USDMAD:\s*([0-9]+\.?[0-9]*)\s*\|\s*([0-9]+\.?[0-9]*)/gi,
        /USD\s*MAD:\s*([0-9]+\.?[0-9]*)\s*\|\s*([0-9]+\.?[0-9]*)/gi,
        /USD\/MAD:\s*([0-9]+\.?[0-9]*)\s*\|\s*([0-9]+\.?[0-9]*)/gi
      ],
      // Format séparé: deux nombres consécutifs près de EUR ou USD
      separateEUR: [
        /EUR.*?([0-9]{1,2}\.[0-9]{4}).*?([0-9]{1,2}\.[0-9]{4})/gi,
        /EUR.*?([0-9]{1,2}\.[0-9]{3,5}).*?([0-9]{1,2}\.[0-9]{3,5})/gi
      ],
      separateUSD: [
        /USD.*?([0-9]{1,2}\.[0-9]{4}).*?([0-9]{1,2}\.[0-9]{4})/gi,
        /USD.*?([0-9]{1,2}\.[0-9]{3,5}).*?([0-9]{1,2}\.[0-9]{3,5})/gi
      ]
    };

    // Fonction pour extraire les taux
    const extractRates = (currency: string, patternGroups: RegExp[][]) => {
      for (const patternGroup of patternGroups) {
        for (const pattern of patternGroup) {
          pattern.lastIndex = 0; // Reset regex
          const match = pattern.exec(html);
          if (match && match[1] && match[2]) {
            const rate1 = normalize(match[1]);
            const rate2 = normalize(match[2]);
            
            console.log(`${currency} rates found:`, rate1, rate2);
            
            if (!isNaN(rate1) && !isNaN(rate2) && rate1 > 0 && rate2 > 0) {
              // Le prix le plus petit est celui d'achat
              const buyRate = Math.min(rate1, rate2);
              const sellRate = Math.max(rate1, rate2);
              
              rates.push({
                currency: currency,
                buyRate: buyRate,
                sellRate: sellRate
              });
              return true; // Trouvé
            }
          }
        }
      }
      return false; // Pas trouvé
    };

    // Extraire EUR
    extractRates('EUR', [patterns.tickerEUR, patterns.separateEUR]);
    
    // Extraire USD
    extractRates('USD', [patterns.tickerUSD, patterns.separateUSD]);

    console.log('BMCE parsing result:', rates);
    
    return rates;
  }

  static async getExchangeRates(): Promise<BankRates[]> {
    try {
      // Scraper les quatre sites en parallèle
      // BMCE nécessite JavaScript activé pour le ticker dynamique
      const [populaireHtml, attijariwafaHtml, bankAlMaghrebHtml, bmceCapitalHtml] = await Promise.all([
        this.scrapePage(BANK_URLS.bankPopulaire, false),
        this.scrapePage(BANK_URLS.attijariwafa, false),
        this.scrapePage(BANK_URLS.bankAlMaghreb, false),
        this.scrapePage(BANK_URLS.bmceCapital, true) // JavaScript activé pour BMCE
      ]);

      const bankRates: BankRates[] = [];
      const currentTime = new Date().toLocaleString('fr-FR');

      // Traiter les données de Bank Populaire
      if (populaireHtml) {
        const populaireRates = this.parsePopulaireRates(populaireHtml);
        if (populaireRates.length > 0) {
          bankRates.push({
            bankName: "Bank Populaire",
            rates: populaireRates,
            lastUpdated: currentTime
          });
        }
      }

      // Traiter les données d'Attijariwafa
      if (attijariwafaHtml) {
        const attijariwafaRates = this.parseAttijariwafaRates(attijariwafaHtml);
        if (attijariwafaRates.length > 0) {
          bankRates.push({
            bankName: "Attijariwafa Bank",
            rates: attijariwafaRates,
            lastUpdated: currentTime
          });
        }
      }

      // Traiter les données de Bank Al-Maghreb
      if (bankAlMaghrebHtml) {
        const bankAlMaghrebRates = this.parseBankAlMaghrebRates(bankAlMaghrebHtml);
        const bdtReferenceRates = this.parseBDTReferenceRates(bankAlMaghrebHtml);
        
        if (bankAlMaghrebRates.length > 0 || bdtReferenceRates.length > 0) {
          bankRates.push({
            bankName: "Bank Al-Maghreb (Référence)",
            rates: bankAlMaghrebRates,
            bdtReferenceRates: bdtReferenceRates,
            lastUpdated: currentTime
          });
        }
      }

      // Traiter les données de BMCE Capital Markets
      console.log('=== BMCE DEBUG ===');
      console.log('BMCE HTML received:', bmceCapitalHtml ? 'YES' : 'NO');
      console.log('BMCE HTML length:', bmceCapitalHtml ? bmceCapitalHtml.length : 0);
      
      if (bmceCapitalHtml) {
        const bmceCapitalRates = this.parseBMCECapitalRates(bmceCapitalHtml);
        console.log('BMCE Rates extracted:', bmceCapitalRates);
        console.log('BMCE Rates count:', bmceCapitalRates.length);
        
        if (bmceCapitalRates.length > 0) {
          console.log('✅ Adding BMCE to bank list');
          bankRates.push({
            bankName: "BMCE Capital Markets",
            rates: bmceCapitalRates,
            lastUpdated: currentTime
          });
        } else {
          console.log('❌ No BMCE rates found - not adding to bank list');
        }
      } else {
        console.log('❌ No BMCE HTML data received from API');
      }
      console.log('=== END BMCE DEBUG ===');

      if (bankRates.length === 0) {
        throw new Error('Aucune donnée de taux de change récupérée');
      }

      return bankRates;
    } catch (error) {
      console.error('Erreur lors de la récupération des taux:', error);
      throw error instanceof Error ? error : new Error('Échec de récupération des taux');
    }
  }

  // Méthode pour préparer les données de comparaison (exclut Bank Al-Maghreb car c'est une référence)
  static prepareComparisonData(bankRates: BankRates[]) {
    // Filtrer Bank Al-Maghreb car c'est une banque de référence, pas commerciale
    const commercialBanks = bankRates.filter(bank => !bank.bankName.includes('Al-Maghreb'));
    
    if (commercialBanks.length < 2) return [];

    const bp = commercialBanks.find(bank => bank.bankName.includes('Populaire'));
    const att = commercialBanks.find(bank => bank.bankName.includes('Attijariwafa'));
    const bmce = commercialBanks.find(bank => bank.bankName.includes('BMCE'));

    // Comparaison étendue avec BMCE si disponible
    const comparison = [];
    
    // Comparer USD
    const bpUsd = bp?.rates.find(rate => rate.currency === 'USD');
    const attUsd = att?.rates.find(rate => rate.currency === 'USD');
    const bmceUsd = bmce?.rates.find(rate => rate.currency === 'USD');
    
    if ((bpUsd && attUsd) || (bpUsd && bmceUsd) || (attUsd && bmceUsd)) {
      const usdComparison: any = { currency: 'USD' };
      
      if (bpUsd) usdComparison.bankPopulaire = { buy: bpUsd.buyRate, sell: bpUsd.sellRate };
      if (attUsd) usdComparison.attijariwafa = { buy: attUsd.buyRate, sell: attUsd.sellRate };
      if (bmceUsd) usdComparison.bmceCapital = { buy: bmceUsd.buyRate, sell: bmceUsd.sellRate };
      
      comparison.push(usdComparison);
    }

    // Comparer EUR
    const bpEur = bp?.rates.find(rate => rate.currency === 'EUR');
    const attEur = att?.rates.find(rate => rate.currency === 'EUR');
    const bmceEur = bmce?.rates.find(rate => rate.currency === 'EUR');
    
    if ((bpEur && attEur) || (bpEur && bmceEur) || (attEur && bmceEur)) {
      const eurComparison: any = { currency: 'EUR' };
      
      if (bpEur) eurComparison.bankPopulaire = { buy: bpEur.buyRate, sell: bpEur.sellRate };
      if (attEur) eurComparison.attijariwafa = { buy: attEur.buyRate, sell: attEur.sellRate };
      if (bmceEur) eurComparison.bmceCapital = { buy: bmceEur.buyRate, sell: bmceEur.sellRate };
      
      comparison.push(eurComparison);
    }

    return comparison;
  }
}

/*
INTÉGRATION API NINJA TERMINÉE

Le service utilise maintenant l'API Ninja pour scraper les sites des banques.
Les parseurs HTML sont basiques et devront être affinés selon la structure réelle des pages.

Pour optimiser l'extraction des taux:
1. Examiner la structure HTML des pages scrapées
2. Ajuster les méthodes parsePopulaireRates() et parseAttijariwafaRates()
3. Implémenter des regex ou des sélecteurs plus précis pour extraire les valeurs exactes

Note sécurité: La clé API est actuellement en dur dans le code. 
Pour la production, utilisez l'intégration Supabase pour stocker les secrets de manière sécurisée.
*/