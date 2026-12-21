import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Building2, List } from "lucide-react";
import Areas from "@/components/AreasTiposServicioComponents/Areas";
import TiposServicio from "@/components/AreasTiposServicioComponents/TiposServicio";
import { motion } from "framer-motion";

type TabKey = "areas" | "tipos";

export default function AreasTiposServicios() {
  const initialTab: TabKey = useMemo(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab");
    return t === "tipos" ? "tipos" : "areas";
  }, []);
  const [tab, setTab] = useState<TabKey>(initialTab);

  const setTabAndUrl = (t: TabKey) => {
    setTab(t);
    const q = new URLSearchParams(window.location.search);
    q.set("tab", t);
    window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`);
  };

  return (
    <div className="min-h-screen bg-surface-bg p-4 md:p-6">
      <h1 className="text-2xl font-bold text-brand-700 text-center mb-5">Gestión de Áreas y Tipos de Servicio</h1>
      <Card className="w-full max-w-5xl mx-auto bg-surface-card shadow-sm rounded-xl border border-surface-border overflow-hidden">
        {/* Tabs (header) */}
        <CardHeader className="pb-0">
          <div className="flex w-full justify-center">
            <SegmentedControl
              value={tab}
              onChange={setTabAndUrl}
              options={[
                { value: "areas", label: "Áreas", icon: <Building2 className="h-4 w-4" /> },
                { value: "tipos", label: "Tipos de Servicio", icon: <List className="h-4 w-4" /> },
              ]}
            />
          </div>
        </CardHeader>

        {/* Contenido: sin scroll interno; altura estable con min-h */}
        <CardContent className="pt-6 pb-8 px-5 md:px-8">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="min-h-[700px]" // un poco más alto para evitar saltos
          >
            <Tabs value={tab} onValueChange={(v) => setTabAndUrl(v as TabKey)}>
              <TabsContent value="areas" className="space-y-6">
                <Areas embedded />
              </TabsContent>

              <TabsContent value="tipos" className="space-y-6">
                <TiposServicio embedded />
              </TabsContent>
            </Tabs>
          </motion.div>
        </CardContent>
      </Card>
    </div>
  );
}
