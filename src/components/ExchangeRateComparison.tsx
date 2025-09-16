import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, TrendingUp } from "lucide-react";

interface ComparisonRate {
  currency: string;
  bankPopulaire?: { buy: number; sell: number };
  attijariwafa?: { buy: number; sell: number };
  bmceCapital?: { buy: number; sell: number };
}

interface ExchangeRateComparisonProps {
  rates: ComparisonRate[];
}

export const ExchangeRateComparison = ({ rates }: ExchangeRateComparisonProps) => {
  const getBestRate = (type: 'buy' | 'sell', values: { bank: string; rate: number }[]) => {
    if (values.length === 0) return '';
    
    if (type === 'buy') {
      // Pour l'achat, le meilleur taux est le plus élevé
      const best = values.reduce((max, current) => current.rate > max.rate ? current : max);
      return best.bank;
    } else {
      // Pour la vente, le meilleur taux est le plus bas
      const best = values.reduce((min, current) => current.rate < min.rate ? current : min);
      return best.bank;
    }
  };

  const formatRate = (rate: number) => rate.toFixed(4);

  return (
    <Card className="bg-gradient-card backdrop-blur-sm border-0 shadow-card p-6">
      <div className="flex items-center space-x-2 mb-6">
        <TrendingUp className="h-6 w-6 text-financial-primary" />
        <h3 className="text-xl font-bold">Comparaison des Taux</h3>
      </div>

      <div className="space-y-6">
        {rates.map((rate) => {
          const banks = [
            { name: 'Bank Populaire', data: rate.bankPopulaire, key: 'bp' },
            { name: 'Attijariwafa', data: rate.attijariwafa, key: 'att' },
            { name: 'BMCE Capital', data: rate.bmceCapital, key: 'bmce' }
          ].filter(bank => bank.data);

          const buyRates = banks.map(bank => ({ bank: bank.key, rate: bank.data!.buy }));
          const sellRates = banks.map(bank => ({ bank: bank.key, rate: bank.data!.sell }));
          const bestBuyBank = getBestRate('buy', buyRates);
          const bestSellBank = getBestRate('sell', sellRates);

          return (
            <div key={rate.currency} className="border rounded-lg p-4 bg-background/50">
              <h4 className="text-lg font-semibold mb-4 text-center">
                MAD/{rate.currency}
              </h4>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Taux d'achat */}
                <div className="space-y-2">
                  <p className="text-sm font-medium text-financial-success mb-2">Taux d'Achat</p>
                  
                  {banks.map((bank, index) => (
                    <div key={bank.key}>
                      <div className="flex items-center justify-between p-2 rounded bg-financial-success/10">
                        <span className="text-sm">{bank.name}</span>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold">{formatRate(bank.data!.buy)}</span>
                          {bestBuyBank === bank.key && (
                            <Badge className="bg-financial-success text-white text-xs">Meilleur</Badge>
                          )}
                        </div>
                      </div>
                      {index < banks.length - 1 && (
                        <div className="flex items-center justify-center py-1">
                          <ArrowRight className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Taux de vente */}
                <div className="space-y-2">
                  <p className="text-sm font-medium text-financial-danger mb-2">Taux de Vente</p>
                  
                  {banks.map((bank, index) => (
                    <div key={bank.key}>
                      <div className="flex items-center justify-between p-2 rounded bg-financial-danger/10">
                        <span className="text-sm">{bank.name}</span>
                        <div className="flex items-center space-x-2">
                          <span className="font-bold">{formatRate(bank.data!.sell)}</span>
                          {bestSellBank === bank.key && (
                            <Badge className="bg-financial-danger text-white text-xs">Meilleur</Badge>
                          )}
                        </div>
                      </div>
                      {index < banks.length - 1 && (
                        <div className="flex items-center justify-center py-1">
                          <ArrowRight className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};