# Web del Club 1874 y Desayunos 1874

Prototipo de la web que propone el plan de comunicación (GPSC): **alta en el Club 1874** con QR,
**encargos por WhatsApp** con el precio a la vista y **Desayunos 1874** para oficinas.
Todo llega a una **hoja de Google Sheets**, que hace de CRM, tal como dice la diapositiva 67.

- HTML, CSS y JavaScript sin dependencias ni compilación.
- Coste: **0 €** con GitHub Pages y Apps Script. Solo se paga el dominio (unos 10–15 €/año), muy por debajo de los 120 €/año presupuestados.

## Estructura

| Archivo | Qué es |
|---|---|
| `index.html` | Inicio con la carta del finde |
| `club.html` | Alta en el Club 1874 (destino del QR del mostrador: `club.html?tienda=rosalia`) |
| `encargos.html` | Catálogo con cantidades que genera el mensaje de WhatsApp |
| `empresas.html` | Formatos, calculadora por persona y solicitud de Viernes Madrileño |
| `privacidad.html` | Plantilla RGPD: **la tiene que revisar la empresa** |
| `js/config.js` | **El único archivo que se toca a diario:** precios, carta del finde, WhatsApp |
| `apps-script/Code.gs` | Backend que guarda los formularios en la hoja |

## Probar en local

```bash
python3 -m http.server 8000
```

Abre http://localhost:8000. Sin `appsScriptUrl` la web funciona en **modo demo** y no guarda nada.

## Ponerla en marcha

1. **Hoja de clientes:** crea una hoja en Google Sheets con la cuenta de la empresa.
2. **Backend:** en la hoja, ve a *Extensiones → Apps Script*, pega `apps-script/Code.gs`, pulsa *Implementar → Nueva implementación → Aplicación web*,
   elige *Ejecutar como: yo* y *Acceso: cualquier usuario*, y copia la URL en `appsScriptUrl` de `js/config.js`.
   Las pestañas *Socios*, *Encargos* y *Empresas* se crean solas con el primer envío.
3. **WhatsApp:** pon el número de WhatsApp Business en `whatsapp` (formato `34XXXXXXXXX`).
4. **Publicar:** sube la carpeta a un repositorio de GitHub, ve a *Settings → Pages → Deploy from branch*, y después conecta el dominio.
5. **QR:** genera un QR por tienda que apunte a `https://TU-DOMINIO/club.html?tienda=churruca` y otro a `?tienda=rosalia`, para saber dónde se da de alta cada socio.

## Rutina semanal (despacho y gerente)

- **Jueves:** cambiar `cartaFinde` en `config.js` (pieza de la semana y productos) y publicar.
- **Viernes 20:00:** filtrar *Encargos* por fecha y pasar la lista al obrador.
- **Mensual:** cuadro de mando con los socios, los activos y los pedidos de empresa desde la hoja.

## Pendiente de validar con el gerente

- [ ] Precios y nombres del catálogo (`config.js`)
- [ ] Número de WhatsApp Business y enlace de Loopy Loyalty
- [ ] Texto legal de privacidad y CIF
- [ ] Fotos de producto y logo
- [ ] Nombre de la marca en la web (real o ficticio, según la entrega)
