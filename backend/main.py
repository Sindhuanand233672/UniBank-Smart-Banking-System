from bank import BankAccount

account = BankAccount("Sindhu", 5000, 1234)

while True:

    print("\n===== SMART BANKING SYSTEM =====")
    print("1. Deposit")
    print("2. Withdraw")
    print("3. Check Balance")
    print("4. Exit")






























    

    choice = input("Enter your choice: ")

    if choice == "1":

        amount = float(input("Enter amount to deposit: "))
        account.deposit(amount)

    elif choice == "2":

        amount = float(input("Enter amount to withdraw: "))
        pin = int(input("Enter PIN: "))

        account.withdraw(amount, pin)

    elif choice == "3":

        pin = int(input("Enter PIN: "))
        account.check_balance(pin)

    elif choice == "4":

        print("Thank you for using Smart Banking System.")
        break

    else:
        print("Invalid Choice")