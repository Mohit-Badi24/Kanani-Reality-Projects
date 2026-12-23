const loggerMiddleware = (req, res, next) => {
    const method = req.method;
    console.log(`Request Method: ${method}`);
    console.log(`Request URL: ${req.originalUrl}`);
    next();
};

export default loggerMiddleware;