const cds = require("@sap/cds");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { z } = require("zod");
const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const app = cds.app;
function createServer() {
    const server = new McpServer({
        name: "bp-mcp",
        version: "1.0.0"
    });


    server.registerTool("search_business_partner_by_city",
        {
            title: "Search Business Partners by City",
            description: "Find business partners located in a given city and return their basic details",
            inputSchema: {
                city: z.string().describe("City name to search for business partners")
            }
        },
        async ({ city }) => {

            const safeCity = city.replace(/'/g, "''");

            const path = `/A_BusinessPartnerAddress?$filter=substringof('${safeCity}',CityName)&$top=5`;
            console.log(`Constructed OData path: ${path}`);

            try {
                const result = await executeHttpRequest(
                    { destinationName: 'API_BUSINESS_PARTNER' },
                    {
                        method: 'GET',
                        url: path
                    }
                );

                return {
                    content: [{
                        type: 'text',
                        text: `Business Partners in ${city}:\n${JSON.stringify(result.data, null, 2)}`
                    }]
                };
            } catch (error) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error searching by city: ${error.message}`
                    }],
                    isError: true
                };
            }
        });


    server.registerTool("list_business_partners",
        {
            title: "List Business Partners",
            description: "Retrieve a list of business partners with optional pagination",
            inputSchema: {
                top: z.number().optional().describe("Maximum number of results to return"),
                skip: z.number().optional().describe("Number of records to skip for pagination")
            }
        },
        async ({ top = 5, skip = 0 }) => {

            const path = `/A_BusinessPartner?$top=${top}&$skip=${skip}`;

            try {
                const result = await executeHttpRequest(
                    { destinationName: 'API_BUSINESS_PARTNER' },
                    {
                        method: 'GET',
                        url: path
                    }
                );

                return {
                    content: [{
                        type: 'text',
                        text: `Business Partners (top=${top}, skip=${skip}):\n${JSON.stringify(result.data, null, 2)}`
                    }]
                };
            } catch (error) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error listing business partners: ${error.message}`
                    }],
                    isError: true
                };
            }
        });

    server.registerTool("search_business_partner_by_name",
        {
            title: "Search Business Partners by Name",
            description: "Find business partners by matching their name",
            inputSchema: {
                name: z.string().describe("Name of the business partner")
            }
        },
        async ({ name }) => {

            const safeName = name.replace(/'/g, "''");

            const path = `/A_BusinessPartner?$filter=substringof('${safeName}',BusinessPartnerFullName)&$top=5`;

            try {
                const result = await executeHttpRequest(
                    { destinationName: 'API_BUSINESS_PARTNER' },
                    {
                        method: 'GET',
                        url: path
                    }
                );

                return {
                    content: [{
                        type: 'text',
                        text: `Top matching Business Partners:\n${JSON.stringify(result.data, null, 2)}`
                    }]
                };
            } catch (error) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error searching business partner: ${error.message}`
                    }],
                    isError: true
                };
            }
        });

    server.registerTool("get_business_partner_full_profile",
        {
            title: "Get Business Partner Details",
            description: "Retrieve complete details of a business partner using its ID",
            inputSchema: {
                bpId: z.string().describe("Business Partner ID")
            }
        },
        async ({ bpId }) => {
            const path = `/A_BusinessPartner('${bpId}')?$expand=to_BusinessPartnerAddress,to_BusinessPartnerRole`;

            try {
                const result = await executeHttpRequest(
                    { destinationName: 'API_BUSINESS_PARTNER' },
                    {
                        method: 'GET',
                        url: path
                    }
                );

                return {
                    content: [{
                        type: 'text',
                        text: `Business Partner Full Profile:\n${JSON.stringify(result.data, null, 2)}`
                    }]
                };
            } catch (error) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error fetching profile: ${error.message}`
                    }],
                    isError: true
                };
            }
        });

    server.registerTool("get_business_partner_contact",
        {
            title: "Get Business Partner Contact Information",
            description: "Retrieve contact details such as email and phone for a business partner",
            inputSchema: {
                bpId: z.string().describe("Business Partner ID")
            }
        },
        async ({ bpId }) => {
            const path = `/A_BusinessPartner('${bpId}')?$expand=to_BusinessPartnerAddress/to_EmailAddress,to_BusinessPartnerAddress/to_PhoneNumber`;

            try {
                const result = await executeHttpRequest(
                    { destinationName: 'API_BUSINESS_PARTNER' },
                    {
                        method: 'GET',
                        url: path
                    }
                );

                return {
                    content: [{
                        type: 'text',
                        text: `Contact Details:\n${JSON.stringify(result.data, null, 2)}`
                    }]
                };
            } catch (error) {
                return {
                    content: [{
                        type: 'text',
                        text: `Error fetching contact: ${error.message}`
                    }],
                    isError: true
                };
            }
        });

    return server;
}

app.get("/health", (req, res) => {
    res.json({
        status: "healthy",
        service: "BTP MCP HTTP Server",
        timestamp: new Date().toISOString()
    });
});

app.get("/", (req, res) => {
    res.json({
        service: "BTP MCP HTTP Server",
        status: "running",
        endpoints: {
            health: "/health (GET)",
            mcp: "/mcp (POST)"
        },
        message: "POST MCP JSON-RPC requests to /mcp endpoint"
    });
});

app.post("/mcp", async (req, res) => {
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined
    });

    try {
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);

        res.on("close", () => {
            transport.close().catch((closeError) => {
                console.error("Error closing transport:", closeError);
            });
            server.close().catch((closeError) => {
                console.error("Error closing server:", closeError);
            });
        });
    } catch (error) {
        console.error("Error handling MCP request:", error);

        if (!res.headersSent) {
            res.status(500).json({
                jsonrpc: "2.0",
                error: {
                    code: -32603,
                    message: error.message || "Internal error"
                },
                id: null
            });
        }
    }
});

app.get("/mcp", (req, res) => {
    res.status(405).json({
        jsonrpc: "2.0",
        error: {
            code: -32000,
            message: "Method not allowed."
        },
        id: null
    });
});

app.delete("/mcp", (req, res) => {
    res.status(405).json({
        jsonrpc: "2.0",
        error: {
            code: -32000,
            message: "Method not allowed."
        },
        id: null
    });
});
