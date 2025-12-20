const authUserRepository = require("../repositories/authRepository");

exports.authMiddleware = async (req, res, next) => {
  // Check request headers has authorization or not
  const auth_token = req.headers.auth_token;
  const uuid = req.headers.uuid;

  //Check user auth token
  if (!auth_token) {
    return res.json({
      status: false,
      code: 401,
      error: "Token not found",
    });
  }

  //Check user code
  if (!uuid) {
    return res.json({
      status: false,
      code: 401,
      error: "UUID not found",
    });
  }

  // Verify the token
  const check_token = await authUserRepository.checkAuthentication(
    auth_token,
    uuid
  );
  if (check_token) {
    console.log("Authenticated");
    next();
  } else {
    return res.json({
      status: false,
      code: 401,
      message: "Authentication Failed!",
    });
  }
};
