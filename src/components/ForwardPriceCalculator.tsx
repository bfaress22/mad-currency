import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Calculator, Calendar, TrendingUp, Settings, ChevronDown, ChevronUp, Trash2, X } from "lucide-react";

interface ExchangeRate {
  currency: string;
  buyRate: number;
  sellRate: number;
}

interface BankRates {
  bankName: string;
  rates: ExchangeRate[];
  lastUpdated: string;
}

interface ForwardRate {
  maturity: string;
  days: number;
  forwardBuyRate: number;
  forwardSellRate: number;
  premium: number;
  dateValue?: Date; // Pour le tri par date
  isCustom?: boolean; // Pour distinguer les dates personnalisées
}

interface ForwardPriceCalculatorProps {
  bankRates: BankRates[];
}

// Interface pour les paramètres avancés
interface AdvancedParameters {
  madRate: number;           // Taux d'intérêt MAD
  eurRate: number;           // Taux d'intérêt EUR
  usdRate: number;           // Taux d'intérêt USD
  volatility: number;        // Volatilité implicite (%)
  liquiditySpread: number;   // Spread de liquidité (bp)
  creditSpread: number;      // Spread de crédit (bp)
  inflationMad: number;      // Inflation anticipée MAD (%)
  inflationForeign: number;  // Inflation anticipée devise étrangère (%)
  riskPremium: number;       // Prime de risque pays (bp)
}

// Valeurs par défaut (basées sur les standards Bloomberg/Reuters)
const DEFAULT_PARAMETERS: AdvancedParameters = {
  madRate: 3.00,           // Taux directeur Bank Al-Maghreb
  eurRate: 4.50,           // Taux de référence BCE
  usdRate: 5.25,           // Taux de référence Fed
  volatility: 8.50,        // Volatilité EUR/MAD typique
  liquiditySpread: 5.0,    // 5 bp de spread de liquidité
  creditSpread: 15.0,      // 15 bp de spread de crédit
  inflationMad: 2.0,       // Inflation cible Bank Al-Maghreb
  inflationForeign: 2.0,   // Inflation cible BCE/Fed
  riskPremium: 25.0,       // Prime de risque pays Maroc
};

export const ForwardPriceCalculator = ({ bankRates }: ForwardPriceCalculatorProps) => {
  const [selectedBank, setSelectedBank] = useState<string>("");
  const [selectedCurrency, setSelectedCurrency] = useState<string>("EUR");
  const [customDate, setCustomDate] = useState<string>("");
  const [forwardRates, setForwardRates] = useState<ForwardRate[]>([]);
  const [customForwardRates, setCustomForwardRates] = useState<ForwardRate[]>([]);
  const [parameters, setParameters] = useState<AdvancedParameters>(DEFAULT_PARAMETERS);
  const [useAdvancedMode, setUseAdvancedMode] = useState<boolean>(false);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState<boolean>(false);

  // Maturités par défaut
  const defaultMaturities = [
    { label: "1 Mois", days: 30 },
    { label: "3 Mois", days: 90 },
    { label: "6 Mois", days: 180 },
    { label: "1 An", days: 365 },
    { label: "2 Ans", days: 730 }
  ];

  // Filtrer les banques commerciales (exclure Bank Al-Maghreb)
  const commercialBanks = bankRates.filter(bank => !bank.bankName.includes('Al-Maghreb'));

  // Calculer le forward price avec les paramètres avancés
  const calculateForwardPrice = (spotRate: number, days: number, isBuyRate: boolean = true): number => {
    const timeToMaturity = days / 365;
    
    if (useAdvancedMode) {
      // Modèle avancé inspiré des plateformes Bloomberg/Reuters
      const domesticRate = parameters.madRate;
      const foreignRate = selectedCurrency === 'EUR' ? parameters.eurRate : parameters.usdRate;
      
      // 1. Calcul de base avec taux d'intérêt
      const interestRateDifferential = (domesticRate - foreignRate) / 100;
      let forwardRate = spotRate * Math.exp(interestRateDifferential * timeToMaturity);
      
      // 2. Ajustement pour l'inflation (Parité du Pouvoir d'Achat)
      const inflationDifferential = (parameters.inflationMad - parameters.inflationForeign) / 100;
      forwardRate *= Math.exp(inflationDifferential * timeToMaturity);
      
      // 3. Ajustement pour le risque pays
      const riskAdjustment = (parameters.riskPremium / 10000) * timeToMaturity;
      forwardRate *= (1 + riskAdjustment);
      
      // 4. Ajustement pour la liquidité
      const liquidityAdjustment = (parameters.liquiditySpread / 10000) * Math.sqrt(timeToMaturity);
      forwardRate *= (1 + (isBuyRate ? liquidityAdjustment : -liquidityAdjustment));
      
      // 5. Ajustement pour le crédit
      const creditAdjustment = (parameters.creditSpread / 10000) * timeToMaturity;
      forwardRate *= (1 + creditAdjustment);
      
      // 6. Ajustement pour la volatilité (terme de convexité)
      const volatilityAdjustment = 0.5 * Math.pow(parameters.volatility / 100, 2) * timeToMaturity;
      forwardRate *= Math.exp(volatilityAdjustment);
      
      return forwardRate;
    } else {
      // Modèle simplifié (original)
      const domesticRate = parameters.madRate;
      const foreignRate = selectedCurrency === 'EUR' ? parameters.eurRate : parameters.usdRate;
      const domesticFactor = 1 + (domesticRate / 100) * timeToMaturity;
      const foreignFactor = 1 + (foreignRate / 100) * timeToMaturity;
      
      return spotRate * (domesticFactor / foreignFactor);
    }
  };

  // Calculer le premium/discount en points de base
  const calculatePremium = (forwardRate: number, spotRate: number): number => {
    return ((forwardRate - spotRate) / spotRate) * 10000; // En points de base
  };

  // Calculer les forwards pour les maturités par défaut
  useEffect(() => {
    if (selectedBank && selectedCurrency) {
      const bank = commercialBanks.find(b => b.bankName === selectedBank);
      if (bank) {
        const currencyRate = bank.rates.find(r => r.currency === selectedCurrency);
        if (currencyRate) {
          const calculatedRates = defaultMaturities.map(maturity => {
            const forwardBuy = calculateForwardPrice(currencyRate.buyRate, maturity.days, true);
            const forwardSell = calculateForwardPrice(currencyRate.sellRate, maturity.days, false);
            const spotMid = (currencyRate.buyRate + currencyRate.sellRate) / 2;
            const forwardMid = (forwardBuy + forwardSell) / 2;
            
            return {
              maturity: maturity.label,
              days: maturity.days,
              forwardBuyRate: forwardBuy,
              forwardSellRate: forwardSell,
              premium: calculatePremium(forwardMid, spotMid)
            };
          });

          setForwardRates(calculatedRates);
        }
      }
    }
  }, [selectedBank, selectedCurrency, bankRates, parameters, useAdvancedMode]);

  // Calculer le forward pour une date personnalisée
  const calculateCustomForward = () => {
    if (!customDate || !selectedBank || !selectedCurrency) return;

    const selectedDateObj = new Date(customDate);
    const today = new Date();
    const diffTime = selectedDateObj.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) return;

    // Vérifier si cette date existe déjà
    const existingCustomRate = customForwardRates.find(rate => 
      rate.dateValue && rate.dateValue.getTime() === selectedDateObj.getTime()
    );
    
    if (existingCustomRate) {
      // Si la date existe déjà, ne pas l'ajouter
      return;
    }

    const bank = commercialBanks.find(b => b.bankName === selectedBank);
    if (bank) {
      const currencyRate = bank.rates.find(r => r.currency === selectedCurrency);
      if (currencyRate) {
        const forwardBuy = calculateForwardPrice(currencyRate.buyRate, diffDays, true);
        const forwardSell = calculateForwardPrice(currencyRate.sellRate, diffDays, false);
        const spotMid = (currencyRate.buyRate + currencyRate.sellRate) / 2;
        const forwardMid = (forwardBuy + forwardSell) / 2;

        const customRate: ForwardRate = {
          maturity: selectedDateObj.toLocaleDateString('fr-FR'),
          days: diffDays,
          forwardBuyRate: forwardBuy,
          forwardSellRate: forwardSell,
          premium: calculatePremium(forwardMid, spotMid),
          dateValue: selectedDateObj,
          isCustom: true
        };

        // Ajouter à la liste des dates personnalisées
        setCustomForwardRates(prev => [...prev, customRate]);
        setCustomDate(""); // Vider le champ de date
      }
    }
  };

  // Supprimer une date personnalisée
  const removeCustomForward = (dateToRemove: Date) => {
    setCustomForwardRates(prev => 
      prev.filter(rate => !rate.dateValue || rate.dateValue.getTime() !== dateToRemove.getTime())
    );
  };

  // Vider toutes les dates personnalisées
  const clearAllCustomForwards = () => {
    setCustomForwardRates([]);
  };

  // Recalculer les dates personnalisées quand les paramètres changent
  useEffect(() => {
    if (selectedBank && selectedCurrency && customForwardRates.length > 0) {
      const bank = commercialBanks.find(b => b.bankName === selectedBank);
      if (bank) {
        const currencyRate = bank.rates.find(r => r.currency === selectedCurrency);
        if (currencyRate) {
          const updatedCustomRates = customForwardRates.map(customRate => {
            if (customRate.dateValue) {
              const forwardBuy = calculateForwardPrice(currencyRate.buyRate, customRate.days, true);
              const forwardSell = calculateForwardPrice(currencyRate.sellRate, customRate.days, false);
              const spotMid = (currencyRate.buyRate + currencyRate.sellRate) / 2;
              const forwardMid = (forwardBuy + forwardSell) / 2;
              
              return {
                ...customRate,
                forwardBuyRate: forwardBuy,
                forwardSellRate: forwardSell,
                premium: calculatePremium(forwardMid, spotMid)
              };
            }
            return customRate;
          });
          setCustomForwardRates(updatedCustomRates);
        }
      }
    }
  }, [selectedBank, selectedCurrency, parameters, useAdvancedMode]);

  // Combiner et trier toutes les dates (défaut + personnalisées)
  const getAllForwardRates = (): ForwardRate[] => {
    const today = new Date();
    
    // Ajouter dateValue aux maturités par défaut pour le tri
    const defaultRatesWithDates = forwardRates.map(rate => ({
      ...rate,
      dateValue: new Date(today.getTime() + rate.days * 24 * 60 * 60 * 1000),
      isCustom: false
    }));

    // Combiner toutes les dates
    const allRates = [...defaultRatesWithDates, ...customForwardRates];
    
    // Trier par date (dateValue)
    return allRates.sort((a, b) => {
      if (!a.dateValue || !b.dateValue) return 0;
      return a.dateValue.getTime() - b.dateValue.getTime();
    });
  };

  const formatRate = (rate: number) => rate.toFixed(4);
  const formatPremium = (premium: number) => {
    const sign = premium >= 0 ? '+' : '';
    return `${sign}${premium.toFixed(1)} bp`;
  };

  const getPremiumColor = (premium: number) => {
    if (premium > 0) return "text-financial-success";
    if (premium < 0) return "text-financial-danger";
    return "text-financial-neutral";
  };

  return (
    <Card className="bg-gradient-card backdrop-blur-sm border-0 shadow-card p-6">
      <div className="flex items-center space-x-2 mb-6">
        <Calculator className="h-6 w-6 text-financial-primary" />
        <h3 className="text-xl font-bold">Calculateur de Prix Forward</h3>
      </div>

      <Tabs defaultValue="basic" className="mb-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="basic" onClick={() => setUseAdvancedMode(false)}>Mode Standard</TabsTrigger>
          <TabsTrigger value="advanced" onClick={() => setUseAdvancedMode(true)}>Mode Avancé</TabsTrigger>
        </TabsList>
        
        <TabsContent value="basic" className="space-y-4">
          {/* Sélecteurs de base */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="bank-select">Banque</Label>
              <Select value={selectedBank} onValueChange={setSelectedBank}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une banque" />
                </SelectTrigger>
                <SelectContent>
                  {commercialBanks.map((bank) => (
                    <SelectItem key={bank.bankName} value={bank.bankName}>
                      {bank.bankName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="currency-select">Devise</Label>
              <Select value={selectedCurrency} onValueChange={setSelectedCurrency}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une devise" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EUR">EUR/MAD</SelectItem>
                  <SelectItem value="USD">USD/MAD</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="advanced" className="space-y-4">
          {/* Sélecteurs + Paramètres avancés */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="space-y-2">
              <Label htmlFor="bank-select">Banque</Label>
              <Select value={selectedBank} onValueChange={setSelectedBank}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une banque" />
                </SelectTrigger>
                <SelectContent>
                  {commercialBanks.map((bank) => (
                    <SelectItem key={bank.bankName} value={bank.bankName}>
                      {bank.bankName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="currency-select">Devise</Label>
              <Select value={selectedCurrency} onValueChange={setSelectedCurrency}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner une devise" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EUR">EUR/MAD</SelectItem>
                  <SelectItem value="USD">USD/MAD</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Paramètres avancés */}
          <Collapsible open={isAdvancedOpen} onOpenChange={setIsAdvancedOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="w-full justify-between">
                <div className="flex items-center space-x-2">
                  <Settings className="h-4 w-4" />
                  <span>Paramètres Avancés</span>
                </div>
                {isAdvancedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-4 p-4 border rounded-lg bg-muted/20">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Taux d'intérêt */}
                <div className="space-y-3">
                  <h4 className="font-medium text-financial-primary">Taux d'Intérêt (%)</h4>
                  <div className="space-y-2">
                    <div>
                      <Label className="text-xs">MAD</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={parameters.madRate}
                        onChange={(e) => setParameters({...parameters, madRate: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">EUR</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={parameters.eurRate}
                        onChange={(e) => setParameters({...parameters, eurRate: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">USD</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={parameters.usdRate}
                        onChange={(e) => setParameters({...parameters, usdRate: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                  </div>
                </div>

                {/* Paramètres de marché */}
                <div className="space-y-3">
                  <h4 className="font-medium text-financial-primary">Marché</h4>
                  <div className="space-y-2">
                    <div>
                      <Label className="text-xs">Volatilité (%)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={parameters.volatility}
                        onChange={(e) => setParameters({...parameters, volatility: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Spread Liquidité (bp)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={parameters.liquiditySpread}
                        onChange={(e) => setParameters({...parameters, liquiditySpread: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Spread Crédit (bp)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={parameters.creditSpread}
                        onChange={(e) => setParameters({...parameters, creditSpread: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                  </div>
                </div>

                {/* Paramètres macroéconomiques */}
                <div className="space-y-3">
                  <h4 className="font-medium text-financial-primary">Macroéconomie</h4>
                  <div className="space-y-2">
                    <div>
                      <Label className="text-xs">Inflation MAD (%)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={parameters.inflationMad}
                        onChange={(e) => setParameters({...parameters, inflationMad: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Inflation Devise (%)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={parameters.inflationForeign}
                        onChange={(e) => setParameters({...parameters, inflationForeign: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Prime Risque Pays (bp)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={parameters.riskPremium}
                        onChange={(e) => setParameters({...parameters, riskPremium: parseFloat(e.target.value) || 0})}
                        className="h-8"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex space-x-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => setParameters(DEFAULT_PARAMETERS)}
                >
                  Réinitialiser
                </Button>
                <div className="text-xs text-muted-foreground mt-1">
                  Valeurs basées sur les standards Bloomberg/Reuters
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </TabsContent>
      </Tabs>

      {/* Calcul pour dates personnalisées */}
      <div className="mb-6 p-4 bg-background/50 rounded-lg border">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <Calendar className="h-5 w-5 text-financial-primary" />
            <Label className="font-medium">Ajouter des Dates Spécifiques</Label>
          </div>
          {customForwardRates.length > 0 && (
            <Button 
              variant="outline" 
              size="sm"
              onClick={clearAllCustomForwards}
              className="text-financial-danger hover:text-financial-danger"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Tout effacer
            </Button>
          )}
        </div>
        <div className="flex space-x-2 mb-3">
          <Input
            type="date"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            min={new Date().toISOString().split('T')[0]}
            className="flex-1"
          />
          <Button 
            onClick={calculateCustomForward}
            disabled={!customDate || !selectedBank || !selectedCurrency}
            className="bg-financial-primary hover:bg-financial-primary-dark"
          >
            <Calendar className="h-4 w-4 mr-1" />
            Ajouter
          </Button>
        </div>
        
        {/* Affichage des dates personnalisées ajoutées */}
        {customForwardRates.length > 0 && (
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">
              Dates ajoutées ({customForwardRates.length}) :
            </Label>
            <div className="flex flex-wrap gap-2">
              {customForwardRates.map((rate, index) => (
                <div key={index} className="flex items-center space-x-1 bg-financial-primary/10 text-financial-primary px-2 py-1 rounded-full text-xs">
                  <span>{rate.maturity}</span>
                  <button
                    onClick={() => rate.dateValue && removeCustomForward(rate.dateValue)}
                    className="hover:text-financial-danger"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tableau des taux forward */}
      {selectedBank && selectedCurrency && (forwardRates.length > 0 || customForwardRates.length > 0) && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <TrendingUp className="h-5 w-5 text-financial-primary" />
              <h4 className="text-lg font-semibold">
                Prix Forward - {selectedBank} - {selectedCurrency}/MAD
              </h4>
            </div>
            <div className="text-sm text-muted-foreground">
              {getAllForwardRates().length} échéance{getAllForwardRates().length > 1 ? 's' : ''}
            </div>
          </div>

          {/* Afficher le taux spot de référence */}
          {(() => {
            const bank = commercialBanks.find(b => b.bankName === selectedBank);
            const rate = bank?.rates.find(r => r.currency === selectedCurrency);
            return rate ? (
              <div className="bg-financial-primary/10 rounded-lg p-3 mb-4">
                <div className="text-center">
                  <p className="text-sm text-muted-foreground mb-1">Taux Spot Actuel</p>
                  <div className="flex justify-center space-x-4">
                    <span className="text-financial-success font-bold">
                      Achat: {formatRate(rate.buyRate)}
                    </span>
                    <span className="text-financial-danger font-bold">
                      Vente: {formatRate(rate.sellRate)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null;
          })()}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-financial-primary text-white">
                  <th className="px-3 py-2 text-left">Maturité</th>
                  <th className="px-3 py-2 text-center">Forward Achat</th>
                  <th className="px-3 py-2 text-center">Forward Vente</th>
                  <th className="px-3 py-2 text-center">Premium/Discount</th>
                  <th className="px-3 py-2 text-center">Type</th>
                </tr>
              </thead>
              <tbody>
                {getAllForwardRates().map((rate, index) => (
                  <tr key={index} className={index % 2 === 0 ? "bg-background" : "bg-muted/30"}>
                    <td className="px-3 py-2 font-medium">
                      <div className="flex items-center space-x-2">
                        <span>{rate.maturity}</span>
                        {rate.isCustom && (
                          <button
                            onClick={() => rate.dateValue && removeCustomForward(rate.dateValue)}
                            className="text-financial-danger hover:text-financial-danger/80"
                            title="Supprimer cette date"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-financial-success">
                      {formatRate(rate.forwardBuyRate)}
                    </td>
                    <td className="px-3 py-2 text-center font-mono text-financial-danger">
                      {formatRate(rate.forwardSellRate)}
                    </td>
                    <td className={`px-3 py-2 text-center font-medium ${getPremiumColor(rate.premium)}`}>
                      {formatPremium(rate.premium)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-1 rounded-full text-xs ${
                        rate.isCustom 
                          ? 'bg-financial-warning/20 text-financial-warning' 
                          : 'bg-financial-primary/20 text-financial-primary'
                      }`}>
                        {rate.isCustom ? 'Personnalisé' : 'Standard'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Note explicative */}
          <div className="text-xs text-muted-foreground mt-4 p-3 bg-muted/20 rounded-lg">
            <p className="font-medium mb-1">Paramètres de calcul :</p>
            {useAdvancedMode ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                <span>• Taux MAD : {parameters.madRate}%</span>
                <span>• Taux {selectedCurrency} : {selectedCurrency === 'EUR' ? parameters.eurRate : parameters.usdRate}%</span>
                <span>• Volatilité : {parameters.volatility}%</span>
                <span>• Spread Liquidité : {parameters.liquiditySpread} bp</span>
                <span>• Spread Crédit : {parameters.creditSpread} bp</span>
                <span>• Prime Risque : {parameters.riskPremium} bp</span>
                <span>• Inflation MAD : {parameters.inflationMad}%</span>
                <span>• Inflation {selectedCurrency} : {parameters.inflationForeign}%</span>
                <span>• Modèle : Bloomberg/Reuters Avancé</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <span>• Taux MAD : {parameters.madRate}%</span>
                <span>• Taux {selectedCurrency} : {selectedCurrency === 'EUR' ? parameters.eurRate : parameters.usdRate}%</span>
                <span>• Formule : Forward = Spot × (1+r_MAD×T)/(1+r_devise×T)</span>
              </div>
            )}
            <p className="mt-1">Premium/Discount en points de base (bp). Positif = Premium, Négatif = Discount</p>
          </div>
        </div>
      )}

      {/* Message si pas de sélection */}
      {(!selectedBank || !selectedCurrency) && (
        <div className="text-center py-8 text-muted-foreground">
          <Calculator className="h-12 w-12 mx-auto mb-2 opacity-50" />
          <p>Sélectionnez une banque et une devise pour calculer les prix forward</p>
        </div>
      )}
    </Card>
  );
};
