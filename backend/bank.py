import json


class BankAccount:

    def __init__(self):

        with open("data.json", "r") as file:
            data = json.load(file)

        self.name = data["name"]
        self.balance = data["balance"]
        self.pin = data["pin"]

    def save_data(self):

        data = {
            "name": self.name,
            "balance": self.balance,
            "pin": self.pin
        }

        with open("data.json", "w") as file:
            json.dump(data, file, indent=4)

    def deposit(self, amount):

        self.balance += amount

        self.save_data()

    def withdraw(self, amount):

        if amount > self.balance:
            return False

        self.balance -= amount

        self.save_data()

        return True

    def get_balance(self):
        return self.balance