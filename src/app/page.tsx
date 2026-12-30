import Dashboard from "@/components/Dashboard";
import pkg from "../../package.json";

export default function Home() {
  return <Dashboard version={pkg.version} />;
}
