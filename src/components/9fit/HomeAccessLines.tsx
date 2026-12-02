import { Link } from "react-router-dom";
import { Activity, Bot, ChartNoAxesCombined, Dumbbell, Utensils } from "lucide-react";
import "./home-access-lines.css";

export function HomeAccessLines({
  onNutrition,
  planLabel,
}: {
  onNutrition: () => void;
  planLabel: string;
}) {
  const items = [
    {
      key: "train",
      label: "Treino",
      name: "Meu treino",
      icon: Dumbbell,
      to: "/9fit/train",
      hint: planLabel,
      caption: "Sua sessão",
    },
    {
      key: "nutrition",
      label: "Nutrição",
      name: "Alimentação e água",
      icon: Utensils,
      action: onNutrition,
      hint: "Consultar alimentação e registrar água",
      caption: "Alimentação e água",
    },
    {
      key: "progress",
      label: "Evolução",
      name: "Minha evolução",
      icon: ChartNoAxesCombined,
      to: "/9fit/progresso",
      hint: "Consultar medidas, metas e histórico",
      caption: "Medidas e metas",
    },
    {
      key: "ron",
      label: "RON",
      name: "Conversar com RON",
      icon: Bot,
      to: "/9fit/ron?context=hub_command",
      hint: "Conversar com o assistente",
      caption: "Seu assistente",
    },
    {
      key: "hub",
      label: "Hub",
      name: "Registrar no Hub",
      icon: Activity,
      to: "/9fit/hub",
      hint: "Registrar a rotina e abrir os gráficos",
      caption: "Registros e gráficos",
    },
  ];
  return (
    <nav className="home-access-lines" aria-label="Acessos do Início">
      {items.map((item, index) => {
        const Icon = item.icon;
        const content = (
          <>
            <span className="home-access-code" aria-hidden="true">
              0{index + 1}
            </span>
            <span className="home-access-icon" aria-hidden="true"><Icon size={22} strokeWidth={1.7} /></span>
            <span className="home-access-label">{item.label}</span>
            <span className="home-access-caption">{item.caption}</span>
          </>
        );
        const props = {
          className: "home-access-item",
          "data-tone": item.key,
          "aria-label": item.name,
          title: item.hint,
        };
        return item.to ? (
          <Link key={item.key} to={item.to} {...props}>
            {content}
          </Link>
        ) : (
          <button key={item.key} type="button" onClick={item.action} {...props}>
            {content}
          </button>
        );
      })}
    </nav>
  );
}
