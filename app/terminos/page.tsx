export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white p-8 rounded-lg shadow-sm">
        <h1 className="text-2xl font-bold mb-6 text-brand">Términos y Condiciones de Uso</h1>
        
        <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
          <p><strong>Última actualización:</strong> {new Date().toLocaleDateString('es-AR')}</p>
          
          <p>Bienvenido al sistema de listas de precios y pedidos de <strong>Hydrom Oleodinámica S.R.L.</strong> Al acceder y utilizar esta plataforma, usted acepta los siguientes términos y condiciones.</p>

          <h2 className="text-lg font-semibold text-slate-800 mt-6">1. Uso de la Plataforma</h2>
          <p>Esta plataforma está destinada exclusivamente a clientes y distribuidores autorizados de Hydrom. El acceso es personal e intransferible. Usted es responsable de mantener la confidencialidad de sus credenciales.</p>

          <h2 className="text-lg font-semibold text-slate-800 mt-6">2. Precios y Disponibilidad</h2>
          <p>Los precios mostrados son netos (sin IVA) y están sujetos a cambios sin previo aviso. La disponibilidad de los productos está sujeta a confirmación de stock al momento de procesar el pedido.</p>

          <h2 className="text-lg font-semibold text-slate-800 mt-6">3. Cotizaciones y Pedidos</h2>
          <p>Las cotizaciones generadas tienen una vigencia de 15 días corridos. Los pedidos confirmados son vinculantes una vez que el vendedor asignado los valide.</p>

          <h2 className="text-lg font-semibold text-slate-800 mt-6">4. Protección de Datos</h2>
          <p>Los datos personales proporcionados serán utilizados exclusivamente para la gestión comercial y logística de sus pedidos. No compartiremos su información con terceros ajenos a la operación.</p>

          <h2 className="text-lg font-semibold text-slate-800 mt-6">5. Propiedad Intelectual</h2>
          <p>Todo el contenido de esta plataforma (logos, imágenes, textos, precios) es propiedad de Hydrom Oleodinámica S.R.L. y no puede ser reproducido sin autorización.</p>

          <h2 className="text-lg font-semibold text-slate-800 mt-6">6. Modificaciones</h2>
          <p>Nos reservamos el derecho de modificar estos términos en cualquier momento. Las modificaciones entrarán en vigencia al ser publicadas en esta página.</p>

          <p className="mt-8 pt-4 border-t border-slate-200 text-xs text-slate-400">
            Hydrom Oleodinámica S.R.L. · Córdoba, Argentina · www.hydromsl.com.ar
          </p>
        </div>

        <div className="mt-8 text-center">
          <a href="/login" className="btn-primary">Volver al inicio</a>
        </div>
      </div>
    </div>
  );
}