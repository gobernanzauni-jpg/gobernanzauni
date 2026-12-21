import React from "react";

interface CardKPIProps {
  title: string;
  value?: number;
  icon: React.ReactNode;
  tendencia?: "up" | "down" | null;
}

export default function CardKPI({ title, value, icon, tendencia }: CardKPIProps) {
  const renderTendencia = () => {
    if (tendencia === "up") {
      return <span className="text-green-600 text-lg ml-2">▲</span>;
    } else if (tendencia === "down") {
      return <span className="text-red-600 text-lg ml-2">▼</span>;
    }
    return null;
  };

  return (
    <div className="bg-white rounded-md px-3 py-2 shadow-sm border border-blue-200 flex items-center justify-between w-full">
      <div className="flex items-center gap-3">
        {/* Icono */}
        <div className="text-blue-600">{icon}</div>

        {/* Contenido */}
        <div className="flex flex-col">
          <p className="text-sm font-bold text-black">{title}</p>
          <div className="flex items-center">
            <p className="text-lg font-bold text-gray-700">
              {typeof value === "number" ? value.toLocaleString() : "0"}
            </p>
            {renderTendencia()}
          </div>
        </div>
      </div>
    </div>
  );
}
