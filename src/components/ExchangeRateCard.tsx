import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowUp, ArrowDown, TrendingUp } from "lucide-react";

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

interface ExchangeRateCardProps {
  bankName: string;
  rates: ExchangeRate[];
  bdtReferenceRates?: BDTReferenceRate[];
  lastUpdated: string;
  isLoading?: boolean;
}

export const ExchangeRateCard = ({ bankName, rates, bdtReferenceRates, lastUpdated, isLoading }: ExchangeRateCardProps) => {
  const formatRate = (rate: number) => rate.toFixed(4);
  
  const getChangeColor = (change?: number) => {
    if (!change) return "financial-neutral";
    return change > 0 ? "financial-success" : "financial-danger";
  };

  const getChangeIcon = (change?: number) => {
    if (!change) return <TrendingUp className="h-4 w-4" />;
    return change > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />;
  };

  return (
    <Card className="bg-gradient-card backdrop-blur-sm border-0 shadow-card hover:shadow-hover transition-all duration-300 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-bold text-foreground">{bankName}</h3>
        <Badge variant="secondary" className="bg-financial-primary/10 text-financial-primary border-0">
          {isLoading ? "Mise à jour..." : "En ligne"}
        </Badge>
      </div>
      
      {/* Afficher les taux de change seulement pour les banques commerciales */}
      {!bankName.includes('Al-Maghreb') && (
        <div className="space-y-4">
          {rates.map((rate) => (
            <div key={rate.currency} className="border-l-4 border-financial-primary pl-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-2">
                  <span className="text-lg font-semibold">MAD/{rate.currency}</span>
                  {rate.change !== undefined && (
                    <div className={`flex items-center space-x-1 text-${getChangeColor(rate.change)}`}>
                      {getChangeIcon(rate.change)}
                      <span className="text-sm font-medium">
                        {rate.changePercent?.toFixed(2)}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-financial-success/10 rounded-lg p-3">
                  <p className="text-sm text-muted-foreground mb-1">Achat</p>
                  <p className="text-lg font-bold text-financial-success">
                    {formatRate(rate.buyRate)}
                  </p>
                </div>
                
                <div className="bg-financial-danger/10 rounded-lg p-3">
                  <p className="text-sm text-muted-foreground mb-1">Vente</p>
                  <p className="text-lg font-bold text-financial-danger">
                    {formatRate(rate.sellRate)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tableau des taux de référence BDT pour Bank Al-Maghreb */}
      {bdtReferenceRates && bdtReferenceRates.length > 0 && (
        <div className={bankName.includes('Al-Maghreb') ? "mt-4" : "mt-6 pt-4 border-t border-border"}>
          <h4 className="text-lg font-semibold mb-4 text-financial-primary">
            Référence BDT (*)
          </h4>
          
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-financial-primary text-white">
                  <th className="px-3 py-2 text-left font-medium">Période d'application</th>
                  <th className="px-3 py-2 text-center font-medium">Référence BDT<br/>52 semaines</th>
                  <th className="px-3 py-2 text-center font-medium">Référence BDT<br/>5 ans</th>
                  <th className="px-3 py-2 text-center font-medium">Référence BDT<br/>10 à 15 ans</th>
                </tr>
              </thead>
              <tbody>
                {bdtReferenceRates.map((row, index) => (
                  <tr key={index} className={index % 2 === 0 ? "bg-background" : "bg-muted/30"}>
                    <td className="px-3 py-2 font-medium">{row.period}</td>
                    <td className="px-3 py-2 text-center">{row.rate52weeks.toFixed(2)} %</td>
                    <td className="px-3 py-2 text-center">{row.rate5years.toFixed(2)} %</td>
                    <td className="px-3 py-2 text-center">{row.rate10to15years.toFixed(2)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      
      <div className="mt-4 pt-4 border-t border-border">
        <p className="text-xs text-muted-foreground">
          Dernière mise à jour: {lastUpdated}
        </p>
      </div>
    </Card>
  );
};