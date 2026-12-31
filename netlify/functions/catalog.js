const { handler: storeHandler } = require("./store");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") {
    return {
      statusCode: 405,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      },
      body: JSON.stringify({
        ok: false,
        error: "GET only."
      })
    };
  }

  const response = await storeHandler({
    httpMethod: "POST",
    headers: {},
    body: JSON.stringify({
      action: "catalog",
      payload: {}
    })
  });

  if (response.statusCode !== 200) {
    return response;
  }

  const result = JSON.parse(response.body);

  if (
    !result.ok ||
    result.data?.storage !== "google-sheets" ||
    result.data?.backendVersion !== 3
  ) {
    return {
      statusCode: 502,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      },
      body: JSON.stringify({
        ok: false,
        error: "Invalid catalog response."
      })
    };
  }

  return {
    ...response,
    headers: {
      ...response.headers,

      "Cache-Control": "public, max-age=5",

      "Netlify-CDN-Cache-Control":
        "public, max-age=20, stale-while-revalidate=10, durable"
    }
  };
};