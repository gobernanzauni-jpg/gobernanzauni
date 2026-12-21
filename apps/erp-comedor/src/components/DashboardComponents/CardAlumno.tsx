import { ReactNode } from "react";

interface CardSimpleProps {
  icon: ReactNode;
  title: string;
  value: number;
}

export default function CardSimple({ icon, title, value }: CardSimpleProps) {
  return (
    <div className="flex items-center gap-4 bg-white border border-gray-200 rounded-lg px-4 py-3 shadow-sm w-full">
      <div className="text-indigo-600">
        {icon}
      </div>
      <div>
        <p className="text-sm text-gray-700 font-semibold">{title}</p>
        <p className="text-xl font-bold text-gray-900">{value.toLocaleString()}</p>
      </div>
    </div>
  );
}
