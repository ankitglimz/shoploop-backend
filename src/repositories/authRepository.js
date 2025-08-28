const UserAuth = require("../models/user/userAuth");
const { Op } = require("sequelize");

class authUserRepository {
  // Method to find auth Token
  async checkAuthentication(auth_token, uuid) {
    const getToken = await UserAuth.findOne({
      where: {
        [Op.and]: [{ auth_token: auth_token, uuid: uuid }],
      },
    });
    return getToken; // Return the found
  }
}

module.exports = new authUserRepository();
