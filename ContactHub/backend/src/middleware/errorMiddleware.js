/*1. Create Error Middleware
- Create errorMiddleware.js.
- Define a centralized error-handling function.
- Understand the four parameters: err, req, res, and next.
2. Handle General Errors
- Set a default status code of 500.
- Return an appropriate error message in JSON format.
- Handle unexpected server errors.
3. Handle MongoDB Errors
- Handle invalid MongoDB ObjectId errors.
- Handle Mongoose validation errors.
- Return meaningful error messages.
4. Register Middleware in server.js
- Import the error middleware.
- Register it after all API routes.
- Ensure controllers forward errors using next(error).
5. Test Error Middleware
- Test invalid contact IDs.
- Test requests for contacts that don't exist.
- Test invalid contact data.
- Verify correct HTTP status codes and JSON responses.*/


function errorHandler(err, req, res, next) {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;

  if (err.name === "CastError") {
    statusCode = 400;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
  }

  res.status(statusCode);
  res.json({
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
   // Pass the error to the next middleware (if any)
}

export default errorHandler;